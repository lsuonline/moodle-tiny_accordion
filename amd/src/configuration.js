// This file is part of Moodle - http://moodle.org/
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
 * Tiny accordion configuration.
 *
 * @module      tiny_accordion/configuration
 * @copyright   2026 Catalyst IT Australia
 * @license     http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

import {addToolbarButton, addToolbarSection, addMenubarItem, addContextmenuItem} from 'editor_tiny/utils';
import {getInitialPluginConfiguration, getPluginOptionName} from 'editor_tiny/options';
import {attributesButtonName, pluginName} from './common';

// These are native TinyMCE 6 accordion button names.
const accordionButton = 'accordion';
const accordionRemoveButton = 'accordionremove';

/** @type {string} Extra schema rules so class/style survive on accordion elements. */
const accordionExtendedValidElements = 'details[class|style|id|open|dir|title|lang],summary[class|style|id|dir|title|lang]';

// Default toolbar group if none configured.
const defaultToolbarGroup = 'content';
const advancedGroup = 'advanced';
const accordionSection = 'accordion';

/**
 * Whether both accordion toolbar icons should be shown.
 *
 * @param {Object} options The editor options
 * @returns {boolean}
 */
const showToolbarIcons = (options) => {
    const optionName = getPluginOptionName(pluginName, 'showtoolbaricons');
    const config = getInitialPluginConfiguration(options);
    return config[optionName] ?? true;
};

/**
 * Whether the remove accordion icon should be shown.
 * Only applies when showToolbarIcons is true.
 *
 * @param {Object} options The editor options
 * @returns {boolean}
 */
const showRemoveIcon = (options) => {
    const optionName = getPluginOptionName(pluginName, 'showremoveicon');
    const config = getInitialPluginConfiguration(options);
    return config[optionName] ?? true;
};

/**
 * Get the toolbar group the accordion icons should appear in.
 *
 * @param {Object} options The editor options
 * @returns {string}
 */
const getToolbarGroup = (options) => {
    const optionName = getPluginOptionName(pluginName, 'toolbargroup');
    const config = getInitialPluginConfiguration(options);
    return config[optionName] ?? defaultToolbarGroup;
};

/**
 * Whether the given toolbar configuration already has a button somewhere.
 *
 * On Moodle 5.3+ core's TinyMCE `accordion` plugin registers its own toolbar buttons,
 * so this lets us stay purely additive instead of duplicating them.
 *
 * @param {array|null} toolbar The current toolbar configuration
 * @param {string} button The button name to look for
 * @returns {boolean}
 */
const hasButton = (toolbar, button) => {
    if (!toolbar) {
        return false;
    }
    return toolbar.some((section) => Array.isArray(section.items) && section.items.includes(button));
};

/**
 * Whether the given toolbar configuration already has a section with the given name.
 *
 * @param {array|null} toolbar The current toolbar configuration
 * @param {string} name The section name to look for
 * @returns {boolean}
 */
const hasToolbarSection = (toolbar, name) => Boolean(toolbar) && toolbar.some((section) => section.name === name);

/**
 * Insert accordion buttons into the toolbar.
 *
 * Only adds buttons/sections that are not already present, so this stays
 * purely additive when core (Moodle 5.3+) already provides them.
 *
 * @param {array} instanceToolbar The current toolbar configuration
 * @param {Object} options The editor options
 * @returns {array}
 */
const buildToolbar = (instanceToolbar, options) => {
    const toolbarGroup = getToolbarGroup(options);
    const includeRemove = showRemoveIcon(options);

    const wantedButtons = includeRemove ? [accordionButton, accordionRemoveButton] : [accordionButton];
    const missingButtons = wantedButtons.filter((button) => !hasButton(instanceToolbar, button));

    if (missingButtons.length === 0) {
        // Core (or an earlier plugin) already provides every button we would add.
        return instanceToolbar;
    }

    if (toolbarGroup === advancedGroup) {
        // Create a dedicated section after the advanced group, unless one already exists.
        let toolbar = instanceToolbar;
        if (!hasToolbarSection(toolbar, accordionSection)) {
            toolbar = addToolbarSection(toolbar, accordionSection, advancedGroup, true);
        }
        missingButtons.forEach((button) => {
            toolbar = addToolbarButton(toolbar, accordionSection, button);
        });
        return toolbar;
    }

    // Add directly to the existing toolbar group.
    let toolbar = instanceToolbar;
    missingButtons.forEach((button) => {
        toolbar = addToolbarButton(toolbar, toolbarGroup, button);
    });
    return toolbar;
};

/**
 * Whether the given menubar section already contains the given item.
 *
 * @param {Object|null} menu The current menu configuration
 * @param {string} section The menu section name, e.g. 'insert'
 * @param {string} item The menu item name to look for
 * @returns {boolean}
 */
const hasMenuItem = (menu, section, item) => {
    const items = menu?.[section]?.items;
    if (typeof items !== 'string') {
        return false;
    }
    return items.split(/\s+/).filter(Boolean).includes(item);
};

export const configure = (instanceConfig, options) => {
    if (!instanceConfig) {
        return {};
    }

    let extendedValid = instanceConfig.extended_valid_elements || '';
    if (extendedValid.indexOf('details[') === -1) {
        extendedValid = extendedValid ? `${extendedValid},${accordionExtendedValidElements}` : accordionExtendedValidElements;
    }

    // Insert menu: always add our attributes item to Format.
    // The accordion insert item is only added if core (Moodle 5.3+) doesn't already provide it.
    // accordionremove has never been a valid menu item, so it is never added here.
    const menuWithAttributes = addMenubarItem(instanceConfig.menu, 'format', attributesButtonName);
    const menu = hasMenuItem(instanceConfig.menu, 'insert', accordionButton) ?
        menuWithAttributes :
        addMenubarItem(menuWithAttributes, 'insert', accordionButton);

    // Always register the accordion plugin so existing content renders correctly.
    const pluginsConfig = {
        plugins: `${instanceConfig.plugins} accordion`,
        // eslint-disable-next-line camelcase
        details_initial_state: 'expanded',
        // eslint-disable-next-line camelcase
        details_serialized_state: 'collapsed',
        // eslint-disable-next-line camelcase
        extended_valid_elements: extendedValid,
        menu,
        contextmenu: addContextmenuItem(instanceConfig.contextmenu, attributesButtonName),
    };

    // Only add toolbar icons if showtoolbaricons is enabled.
    // Attributes button is intentionally excluded from the main toolbar —
    // it is accessible via the right-click context menu and the inline
    // context toolbar that appears when the cursor is inside an accordion.
    if (showToolbarIcons(options)) {
        pluginsConfig.toolbar = buildToolbar(instanceConfig.toolbar, options);
    }

    return pluginsConfig;
};