<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <http://www.gnu.org/licenses/>.

/**
 * Regression guards for the built AMD bundles (MD-2388).
 *
 * @package    tiny_accordion
 * @copyright  2026 LSU Online & Continuing Education
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

namespace tiny_accordion;

/**
 * Static analysis of amd/src and amd/build.
 *
 * TinyMCE deprecated the toolbar button API's setDisabled() in 6.6 and removed
 * it in 7.0. Moodle 4.5 ships TinyMCE 7.3.0, so an unguarded call threw a
 * TypeError from inside onSetup, which aborted TinyMCE's init promise chain and
 * left every editor on the site frozen behind a permanent progress overlay.
 *
 * These are deliberately tests of the *built* bundle, because amd/build/*.min.js
 * is what the browser actually loads - a fix applied only to amd/src is a no-op
 * at runtime until grunt has been re-run.
 *
 * @package    tiny_accordion
 * @category   test
 * @coversNothing
 */
final class amd_build_test extends \advanced_testcase {
    /**
     * Absolute path to the plugin directory.
     *
     * @return string
     */
    private function plugin_dir(): string {
        global $CFG;
        return $CFG->dirroot . '/lib/editor/tiny/plugins/accordion';
    }

    /**
     * Every AMD source module must have a corresponding built bundle.
     */
    public function test_every_amd_source_has_a_built_bundle(): void {
        $sources = glob($this->plugin_dir() . '/amd/src/*.js');
        $this->assertNotEmpty($sources, 'No AMD sources found - has the plugin layout changed?');

        foreach ($sources as $source) {
            $name = basename($source, '.js');
            $build = $this->plugin_dir() . '/amd/build/' . $name . '.min.js';
            $this->assertFileExists($build, "Missing built bundle for amd/src/{$name}.js - run grunt amd.");
            $this->assertNotEmpty(trim(file_get_contents($build)), "Built bundle {$name}.min.js is empty.");
        }
    }

    /**
     * The built toolbar bundle must use the TinyMCE 7 setEnabled() API.
     *
     * This is the direct regression guard for MD-2388: before the fix the built
     * bundle contained setDisabled() and no setEnabled() at all.
     */
    public function test_built_commands_bundle_uses_setenabled(): void {
        $build = file_get_contents($this->plugin_dir() . '/amd/build/commands.min.js');

        $this->assertStringContainsString(
            'setEnabled',
            $build,
            'commands.min.js does not use the TinyMCE 7 setEnabled() API (see MD-2388).'
        );
    }

    /**
     * No built bundle may call setDisabled() without a feature-detect guard.
     *
     * A guarded fallback (typeof api.setDisabled === 'function') is allowed so the
     * plugin still works on TinyMCE 6; a bare call is not, because it throws on
     * TinyMCE 7 and takes the whole editor down with it.
     */
    public function test_no_unguarded_setdisabled_call_in_built_bundles(): void {
        foreach (glob($this->plugin_dir() . '/amd/build/*.min.js') as $build) {
            $code = file_get_contents($build);
            $offset = 0;

            while (($pos = strpos($code, '.setDisabled(', $offset)) !== false) {
                $context = substr($code, max(0, $pos - 160), min($pos, 160));
                $this->assertStringContainsString(
                    'typeof',
                    $context,
                    'Unguarded setDisabled() call in ' . basename($build) . ' - removed in TinyMCE 7.0, see MD-2388.'
                );
                $offset = $pos + 1;
            }
        }
    }

    /**
     * The built bundles must not be stale with respect to their sources.
     *
     * File modification times are useless here (git does not preserve them), so
     * instead every string literal in a source module must be findable in its
     * built bundle - minification renames identifiers but preserves strings.
     */
    public function test_built_bundles_are_not_stale(): void {
        foreach (glob($this->plugin_dir() . '/amd/src/*.js') as $source) {
            $name = basename($source, '.js');
            $build = $this->plugin_dir() . '/amd/build/' . $name . '.min.js';
            if (!file_exists($build)) {
                // Reported by test_every_amd_source_has_a_built_bundle().
                continue;
            }

            $built = file_get_contents($build);
            foreach ($this->extract_string_literals(file_get_contents($source)) as $literal) {
                $this->assertStringContainsString(
                    $literal,
                    $built,
                    "amd/build/{$name}.min.js looks stale: it does not contain the string "
                        . "'{$literal}' from amd/src/{$name}.js. Re-run grunt amd."
                );
            }
        }
    }

    /**
     * Extract single-quoted string literals from JavaScript source.
     *
     * Comments are stripped first so that apostrophes in prose are not mistaken
     * for quotes. Only literals of a useful length are returned, and any literal
     * containing a character that minification or escaping could alter is skipped.
     *
     * @param string $code JavaScript source.
     * @return string[] Literal contents, without the surrounding quotes.
     */
    private function extract_string_literals(string $code): array {
        // Strip block and line comments.
        $code = preg_replace('~/\*.*?\*/~s', '', $code);
        $code = preg_replace('~^\s*//.*$~m', '', $code);

        preg_match_all("~'([^'\\\\\n]{8,})'~", $code, $matches);

        $literals = [];
        foreach ($matches[1] as $literal) {
            // Skip anything with characters a minifier or escaper may rewrite.
            if (preg_match('~[\x60${}"<>]~', $literal)) {
                continue;
            }
            $literals[$literal] = $literal;
        }

        return array_values($literals);
    }
}
