module.exports = {
  content: ['./src/**/*.jsx'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Source Serif 4"', 'Georgia', 'serif'],
      },
      colors: {
        // Paleta institucional do portal A TARDE
        marinho: { 950: '#061833', 900: '#0b2545', 800: '#123463', 700: '#1a4580' },
        azul: { 50: '#eef5fd', 100: '#d9e8fa', 500: '#2f7fd8', 600: '#1f6dc4', 700: '#1859a3' },
        vermelho: { 50: '#fdeeee', 600: '#d42a20', 700: '#b3211a' },
        laranja: { 500: '#f28c18' },
      },
    },
  },
  plugins: [],
};
