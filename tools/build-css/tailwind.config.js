// The colors, fonts and shapes of the app's look. It used to sit in index.html and api/place.js.
module.exports = {
  content: ['index.html', 'api/*.js', 'signup.js', 'place-page.js', 'bottom-nav.js'],
  // Put together while the page runs, so Tailwind can't find it by reading the code: the quick facts row (index.html)
  safelist: ['sm:grid-cols-1', 'sm:grid-cols-2', 'sm:grid-cols-3', 'sm:grid-cols-4', 'sm:grid-cols-5'],
  theme: { extend: {
    fontFamily: {
      sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      display: ['Fraunces', 'ui-serif', 'Georgia', 'serif']
    },
    borderRadius: { card: '24px', tile: '20px' },
    boxShadow: {
      ring: '0 0 0 1px rgb(255 255 255 / .07)',
      card: '0 0 0 1px rgb(255 255 255 / .06), 0 2px 4px rgb(0 0 0 / .3), 0 10px 28px rgb(0 0 0 / .35)',
      lift: '0 0 0 1px rgb(255 255 255 / .1), 0 4px 8px rgb(0 0 0 / .35), 0 18px 44px rgb(0 0 0 / .5)',
      float: '0 0 0 1px rgb(255 255 255 / .09), 0 8px 24px rgb(0 0 0 / .45), 0 24px 56px rgb(0 0 0 / .55)',
      btn: 'inset 0 1px 0 rgb(255 255 255 / .15), 0 1px 2px rgb(0 0 0 / .18)'
    },
    colors: {
      accent: '#15803D', accentfg: '#FFFFFF', accenthover: '#1A9449', warn: '#F5A524',
      primary: '#F2ECDF', secondary: '#C3CBBE', tertiary: '#8E9B8F',
      page: '#0C140F', raised: '#16211A', inset: '#1B2820',
      line: '#2C3D31', lineweak: '#213027', linestrong: '#3E5444',
      okweak: '#14301F', okink: '#86D9A2',
      infoweak: '#13283A', infoink: '#96C7EE',
      warnweak: '#33220F', warnink: '#F5A962',
      errweak: '#3A1A17', errink: '#F58C7F',
      // Colored words for the access and road labels (no highlighted background)
      freeblue: '#7DB8F2', paid: '#D9C397', paidgreen: '#D9C397', roadred: '#F27466',
      actionblue: '#1D5FA8', actionbluehover: '#174D8A'
    }
  } }
};
