/**
 * Paleta viva y alegre. El CÓDIGO DE ACCIONES no cambia nunca:
 *   verde = cobrar/efectivo/confirmar · morado = Yape · turquesa = Plin · ámbar = fiado/alertas · rojo = anular/mermas/cerrar
 * Los colores "de juego" (sol, mandarina, chicle, cielo, lima, uva, menta) son solo para decorar e identificar categorías.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible"', 'system-ui', 'sans-serif'],
        display: ['"Fredoka"', '"Atkinson Hyperlegible"', 'system-ui', 'sans-serif'],
      },
      colors: {
        fondo: '#EEF6FF',
        papel: '#FFFFFF',
        tinta: '#1C2240',
        suave: '#56618A',
        linea: '#D3DDF0',
        menu: { DEFAULT: '#2747D6', oscuro: '#1A32A8' },
        sol: '#FFD23F',
        mandarina: '#FF8A34',
        chicle: '#FF4F9A',
        cielo: '#2FB5F5',
        lima: '#7CC627',
        uva: '#8E5CF7',
        menta: '#22C7B8',
        cobrar: { DEFAULT: '#0A9150', hover: '#087A43', claro: '#DDF8E8' },
        yape: { DEFAULT: '#742284', hover: '#5E1B6B', claro: '#F4E4F7' },
        plin: { DEFAULT: '#00908A', hover: '#007570', claro: '#D3F5F2' },
        tarjeta: { DEFAULT: '#3B4A6B', hover: '#2C3853', claro: '#E3E8F2' },
        fiado: { DEFAULT: '#FFB01F', hover: '#F29A00', claro: '#FFF2CC', texto: '#5B3200' },
        peligro: { DEFAULT: '#E3262E', hover: '#C21F26', claro: '#FFE1E2' },
      },
      borderWidth: { 3: '3px' },
      keyframes: {
        aparecer: { '0%': { transform: 'scale(.92)', opacity: '0' }, '100%': { transform: 'scale(1)', opacity: '1' } },
        rebote: { '0%,100%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.25)' } },
        caer: { '0%': { transform: 'translateY(-20px) rotate(0)', opacity: '1' }, '100%': { transform: 'translateY(420px) rotate(540deg)', opacity: '0' } },
        parpadeo: { '0%,49%': { opacity: '1' }, '50%,100%': { opacity: '0' } },
      },
      animation: {
        aparecer: 'aparecer .18s ease-out',
        rebote: 'rebote .3s ease-out',
        caer: 'caer 1.6s ease-in forwards',
        parpadeo: 'parpadeo 1s step-end infinite',
      },
    },
  },
  plugins: [],
};
