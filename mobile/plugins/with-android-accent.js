// Gives the native Android theme the app's accent colour, so system UI the app opens (alert
// dialogs, the time picker, text selection handles) is orange like the rest of the app instead of
// AppCompat's default teal. Light and night values mirror PALETTES.{light,dark}.accent in
// @hangman/shared. android/ is generated, so this has to be a config plugin.
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins');

const COLOR = 'colorAccent';

const setColor = (colors, value) =>
  AndroidConfig.Colors.assignColorValue(colors, { name: COLOR, value });

/** @type {import('expo/config-plugins').ConfigPlugin<{ light: string; dark: string }>} */
module.exports = function withAndroidAccent(config, { light, dark }) {
  config = withAndroidColors(config, (c) => {
    c.modResults = setColor(c.modResults, light);
    return c;
  });
  config = withAndroidColorsNight(config, (c) => {
    c.modResults = setColor(c.modResults, dark);
    return c;
  });
  return withAndroidStyles(config, (c) => {
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: COLOR,
      value: `@color/${COLOR}`,
    });
    return c;
  });
};
