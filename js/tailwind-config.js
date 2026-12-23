/* Configuración de tema Tailwind · Paleta azul profundo y Glassmorphism */
if (typeof tailwind !== 'undefined') {
  tailwind.config = {
    darkMode: 'class',
    theme: {
      extend: {
        fontFamily: {
          sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        },
        colors: {
          abyss: {
            950: '#030917',
            900: '#071226',
            850: '#0b1933',
            800: '#102347',
            700: '#183260'
          },
          brand: {
            50: '#ecfeff',
            100: '#cffafe',
            400: '#38bdf8',
            500: '#0ea5e9',
            600: '#0284c7',
            700: '#0369a1'
          }
        },
        boxShadow: {
          glass: '0 12px 40px -12px rgba(2, 8, 23, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
          'glass-soft': '0 8px 28px -10px rgba(2, 8, 23, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.1)',
          'glass-light': '0 10px 32px -12px rgba(15, 33, 68, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.85)'
        }
      }
    }
  };
}
