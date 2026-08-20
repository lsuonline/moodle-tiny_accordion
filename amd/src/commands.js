// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Toolbar and menu registration for accordion attributes.
 *
 * @module      tiny_accordion/commands
 * @copyright   2026 LSU Online & Continuing Education
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {getString} from 'core/str';
import {attributesButtonName, component} from 'tiny_accordion/common';
import {getAccordionDetails, handleAttributesAction} from 'tiny_accordion/ui';

// BEGIN LSU MD-2388 TinyMCE 7 setEnabled compatibility.
/**
 * Enable or disable a TinyMCE toolbar/menu button through whichever API the
 * running TinyMCE exposes.
 *
 * Why this exists (MD-2388): the toolbar button API's `setDisabled()` was
 * deprecated in TinyMCE 6.6 and REMOVED in TinyMCE 7.0. Moodle 4.5 ships
 * TinyMCE 7.3.0, so calling it threw a TypeError from inside `onSetup`. That
 * throw is synchronous while the button is being attached, so it aborted
 * TinyMCE's init promise chain before `cancelProgress()` could run - leaving
 * every editor on the site stuck behind a permanent busy-spinner overlay.
 * Feature-detect instead of calling a fixed name, so a future TinyMCE API
 * change degrades quietly rather than bricking the editor. Please do not
 * "simplify" this back to a single direct call.
 *
 * @param {Object} api The button API handed to onSetup.
 * @param {boolean} enabled Whether the button should be clickable.
 */
const setButtonEnabled = (api, enabled) => {
    if (api && typeof api.setEnabled === 'function') {
        // TinyMCE 6.6+ and 7.x.
        api.setEnabled(enabled);
    } else if (api && typeof api.setDisabled === 'function') {
        // TinyMCE < 7.0 fallback.
        api.setDisabled(!enabled);
    }
    // Neither available: leave the button as-is rather than throwing.
};
// END LSU MD-2388 TinyMCE 7 setEnabled compatibility.

/**
 * @returns {Promise<Function>}
 */
export const getSetup = async() => {
    const buttonText = await getString('accordionattributes', component);

    return (editor) => {
        editor.ui.registry.addButton(attributesButtonName, {
            icon: 'settings',
            tooltip: buttonText,
            onAction: () => handleAttributesAction(editor),
            onSetup: (api) => {
                const update = () => {
                    // BEGIN LSU MD-2388 TinyMCE 7 setEnabled compatibility.
                    // Never let a failure in here escape: onSetup runs inside
                    // TinyMCE's init chain, and an uncaught throw freezes the
                    // whole editor behind the progress overlay (MD-2388).
                    try {
                        const details = getAccordionDetails(editor);
                        setButtonEnabled(api, !!details);
                    } catch (error) {
                        window.console.error('tiny_accordion: failed to update button state', error);
                    }
                    // END LSU MD-2388 TinyMCE 7 setEnabled compatibility.
                };
                editor.on('NodeChange', update);
                editor.on('keyup', update);
                update();
                return () => {
                    editor.off('NodeChange', update);
                    editor.off('keyup', update);
                };
            },
        });

        editor.ui.registry.addMenuItem(attributesButtonName, {
            icon: 'settings',
            text: buttonText,
            onAction: () => handleAttributesAction(editor),
            onSetup: (api) => {
                const update = () => {
                    // MD-2432: this onSetup arrived with the MD-2147 presets work and originally
                    // called api.setEnabled() directly. Route it through the MD-2388 helper and
                    // the same try/catch: a menu item's onSetup runs in the same TinyMCE init
                    // chain as the toolbar button's, so an uncaught throw here freezes the editor
                    // in exactly the way MD-2388 fixed. See setButtonEnabled above.
                    try {
                        setButtonEnabled(api, !!getAccordionDetails(editor));
                    } catch (error) {
                        window.console.error('tiny_accordion: failed to update menu item state', error);
                    }
                };
                editor.on('NodeChange', update);
                update();
                return () => editor.off('NodeChange', update);
            },
        });

        editor.ui.registry.addContextMenu(attributesButtonName, {
            update: (node) => {
                const details = editor.dom.getParent(node, 'details.mce-accordion', editor.getBody());
                return details ? attributesButtonName : '';
            },
        });

        // Include TinyMCE's native accordion buttons alongside ours so they all
        // appear together. Our registration wins for mce-accordion elements
        // (registered after the native plugin), so we must carry Toggle/Delete too.
        editor.ui.registry.addContextToolbar(attributesButtonName, {
            predicate: (node) => {
                const details = editor.dom.getParent(node, 'details.mce-accordion', editor.getBody());
                return !!details;
            },
            items: `accordiontoggle accordionremove ${attributesButtonName}`,
            position: 'node',
            scope: 'node',
        });
    };
};
