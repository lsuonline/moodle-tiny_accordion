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
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

/**
 * Unit tests for tiny_accordion\plugininfo and the tiny/accordion:use capability.
 *
 * @package    tiny_accordion
 * @category   test
 * @copyright  2026 LSU Online & Continuing Education
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 * @covers     \tiny_accordion\plugininfo
 */

namespace tiny_accordion;

/**
 * Tests for the standard Tiny use capability and plugininfo::is_enabled().
 *
 * From Moodle 5.0, editor_tiny\plugin::is_enabled() checks tiny/<plugin>:use and
 * calls debugging() on every editor load when the capability is not defined (MD-2620).
 *
 * @package    tiny_accordion
 * @category   test
 */
final class plugininfo_test extends \advanced_testcase {
    /**
     * The use capability is installed from db/access.php.
     */
    public function test_use_capability_is_defined(): void {
        $this->resetAfterTest();

        $info = get_capability_info('tiny/accordion:use');

        $this->assertNotNull($info);
        $this->assertEquals('read', $info->captype);
        $this->assertEquals(CONTEXT_MODULE, $info->contextlevel);
    }

    /**
     * An editing teacher has the capability in their course.
     */
    public function test_editingteacher_has_use_capability(): void {
        $this->resetAfterTest();

        $course = $this->getDataGenerator()->create_course();
        $teacher = $this->getDataGenerator()->create_and_enrol($course, 'editingteacher');

        $this->assertTrue(
            has_capability('tiny/accordion:use', \core\context\course::instance($course->id), $teacher)
        );
    }

    /**
     * A student keeps the capability, matching the ungated behaviour before Moodle 5.0.
     */
    public function test_student_has_use_capability(): void {
        $this->resetAfterTest();

        $course = $this->getDataGenerator()->create_course();
        $student = $this->getDataGenerator()->create_and_enrol($course, 'student');

        $this->assertTrue(
            has_capability('tiny/accordion:use', \core\context\course::instance($course->id), $student)
        );
    }

    /**
     * is_enabled() returns true for an editing teacher in a course without any debugging.
     */
    public function test_is_enabled_in_course_without_debugging(): void {
        $this->resetAfterTest();

        $course = $this->getDataGenerator()->create_course();
        $teacher = $this->getDataGenerator()->create_and_enrol($course, 'editingteacher');
        $this->setUser($teacher);

        $enabled = plugininfo::is_enabled(
            \core\context\course::instance($course->id),
            ['pluginname' => 'accordion'],
            []
        );

        $this->assertTrue($enabled);
        $this->assertDebuggingNotCalled();
    }

    /**
     * is_enabled() returns true in a category context, as on the course create form.
     */
    public function test_is_enabled_in_category_without_debugging(): void {
        $this->resetAfterTest();

        $category = $this->getDataGenerator()->create_category();
        $categorycontext = \core\context\coursecat::instance($category->id);
        $manager = $this->getDataGenerator()->create_user();
        $managerroleid = $this->get_role_id('manager');
        role_assign($managerroleid, $manager->id, $categorycontext->id);
        $this->setUser($manager);

        $enabled = plugininfo::is_enabled($categorycontext, ['pluginname' => 'accordion'], []);

        $this->assertTrue($enabled);
        $this->assertDebuggingNotCalled();
    }

    /**
     * Look up a role id by shortname.
     *
     * @param string $shortname Role shortname.
     * @return int
     */
    private function get_role_id(string $shortname): int {
        global $DB;
        return (int) $DB->get_field('role', 'id', ['shortname' => $shortname], MUST_EXIST);
    }
}
