import type { Config } from 'tailwindcss'

// NEXORA EXPRESS - brand colours taken from the official logo:
//   navy   #022452  (navy-900)
//   orange #FA5A01  (brand-500)
// "brand" is the orange accent. It keeps the name used by your existing
// classes (bg-brand-600, text-brand-500...), which now render in orange.
export default <Config>{
  content: [
    './app/**/*.{vue,js,ts,jsx,tsx}',
    './components/**/*.{vue,js,ts,jsx,tsx}',
    './layouts/**/*.{vue,js,ts,jsx,tsx}',
    './pages/**/*.{vue,js,ts,jsx,tsx}',
    './app.vue',
    './error.vue',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FFF2EB',
          100: '#FEE1D1',
          200: '#FDC09E',
          300: '#FC9C67',
          400: '#FB7B34',
          500: '#FA5A01',
          600: '#D44C01',
          700: '#AF3F01',
          800: '#913401',
          900: '#702800',
        },
        navy: {
          50: '#F9FAFB',
          100: '#F2F4F6',
          200: '#E6E9EE',
          300: '#D1D8E0',
          400: '#B3BDCB',
          500: '#8D9CB1',
          600: '#677C97',
          700: '#415B7D',
          800: '#203E67',
          900: '#022452',
          950: '#01142D',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgb(2 36 82 / 0.06), 0 6px 20px rgb(2 36 82 / 0.07)',
        'card-lg': '0 2px 4px rgb(2 36 82 / 0.08), 0 12px 32px rgb(2 36 82 / 0.12)',
      },
    },
  },
  plugins: [],
}