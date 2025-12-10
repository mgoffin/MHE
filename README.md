# Multi-Hunt Launcher

This is a small project I used to test out some vibe coding with Claude Sonnet 4.5.

As a Chrome extension, it allows you to:

- Define Categories of URLs, optionally inject values into the URLs, and mass-open the URLs in Tab Groups for organized research and hunting
- Re-organize the order in which tabs are open, and optionally not put into Tab Groups
- Use Chrome's Omnibox feature to quickly access and execute hunts
- Customize identification of values on webpages, and highlight them
- Right-click highlighted items and quickly execute hunts
- Use Chrome's Sidebar to review extracted values, hunt for them, or copy them in defanged, fanged, or "as-is" format for easy input into other applications

## Quick Start

### Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `multi-hunt-extension` folder

### Interacting with the Extension

There are various ways to interact with it:

1. Click on the extension Icon to expose a popup for executing Hunts
2. Right-click a highlighted value to access the contextMenu for executing Hunts
3. In the URL box type `hunt`, then press Tab to access to the Omnibox feature
4. Right-click the extension and select the "Open side panel" option, or click the Side Panel button in the popup

### What is a Hunt?

A Hunt is a mass-opening of URLs that you would normally go to for a given process. That process could be:

- Checking out the daily news
- Opening commonly used websites for your day
- Targeted research into given topics
- Focused value hunting

The basic way to kick off a hunt is to:

1. Click the extension icon to reveal the popup
2. Select the Category, which defines the collection of URLs you are going to open
3. If the Category requires a value to inject into the URLs, provide it in the Values box
4. Define a Tab Group name, where all* opened Tabs will be collected
5. Optionally disabled Tab Grouping
5. Click "Hunt"

* - Categories allow you to define one or more pre-set Tab Groups within it. Only the URLs not inside those Tab Groups will be impacted by the Tab Group name you provide in the pop-up. Similarly, disabling Tab Grouping will only impact URLs not in a pre-set Tab Group.

### IOC Highlighting

IOC Highlighting uses Pattern Matching rules from the configuration to identify values on a webpage that you are interested in, and highlighting them the designated color.

You can turn this on/off from the popup under the IOC Hunter area, by clicking the Magnifying Glass icon. Also, if you want to permanently disable IOC Highlighting on a given website, you can click the Checkmark to turn it to a Red X. This will add it to your configuration options for Disabled Domains. If you ever want to remove it from that list, you can click the Red X in the popup, or go to the Options page.

### Sidebar

The extension comes with Sidebar support. Here, it will collect all of the IOCs, and list them out in Table Format along with the Type from your configuration. Clicking on one will jump you to that value on the page to get additional context. You can also right-click a value in the Sidebar to execute a targeted hunt.

At the top of the Sidebar are three icons:

- Lock: The Unlocked default state means the Sidebar will update automatically as you change tabs. If you want to lock into the IOCs from a specific tab, go to it, and then click the icon to Lock the values in place. This is good for moving around tabs researching IOCs from one page.
- Copy: This will copy the contents of the Sidebar in CSV format to your clipboard
- Bracket: This changes the format of the values when they are copied into your clipboard. By default, they are copied "as-is". Clicking the icon once changes it to Green, which defanges all values before copying. Clicking it again changes it to Red, which fangs all values before copying. Clicking it again cycles it back to its default Gray state.

### Omnibox

The extension comes with Omnibox support. You can access this by going to the Address Bar, typing `hunt`, and then Pressing Tab. You'll see the Omnibox change to "Multi-Hunt Launcher |".

From here, you can start to type the name of a Category, followed by a ":", and then the value you want to use. Pressing Enter will automatically kick off a Hunt using that Category and Value. If the Category doesn't require a value, simply typing the Category name is sufficient.

### Configuration

You can access the configuration options by:

1. Right-clicking the extension icon and going to Options, or
2. Click the extension and go to the Gear icon in the bottom right of the pop-up

All settings are auto-saved on change. Checkboxes are saved immediately. Inputboxes are saved when you press Enter. Values you want to edit can be double-clicked to enable editing mode. Value validation for certain fields will highlight the inputbox red to indicate the value is invalid, and green when it's valid. You can't save a value until it's valid.

There are several tabs for the Options page:

1. General Settings: For manipulating what the Popup settings remember by default, enabling Debug info, enabling dark mode, or turning off IOC auto highlighting entirely.
2. IOC Pattern Matching: There are some canned matching rules, but feel free to add/edit/delete these rules as you see fit to find content on the page that matters most to you. When adding a new Pattern, there's an optional test field to ensure your regex is matching against the value you want. Next to each Pattern is also a Test icon which will expose the testing box for your saved Patterns if you come across weird edge cases and need to make adjustments to your regex.
3. Disabled Domains: Your list of Domains you've forcefully disabled Pattern Matching on. You can add/edit/remove domains from here, or change the wildcards as needed.
4. Categories: This allows you to setup your categories. It has information on how to inject tokens into URLs, and the token types we support. You can create one URL and bulk-add it to multiple categories. You can create/edit/delete categories, change options, add/edit/delete URLs from categories, add/edit/delete Tab Groups from categories, and drag-and-drop to re-order all of them to facilitate the workflow that works best for you. The magnifying glass next to each URL/Tab Group/Category allows you to execute a test-hunt to quickly ensure they are working as you'd expect.
5. Import/Export: Allows you to export your configuration to a `.json` file for sharing or backup, and to Import a configuration file to update yours. You can also Reset the entire configuration to Defaults if you want to start over.

## License

This project is covered under the GNU GPL 3.0 license.