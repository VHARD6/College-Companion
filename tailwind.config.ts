import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // MES Mukunddas Lohia College of Engineering brand palette (sampled from mes_logo.png)
        brand: {
          50: '#eef1fa',
          100: '#d9e0f4',
          200: '#b5c3ea',
          300: '#8aa0dc',
          400: '#5f79cc',
          500: '#3d56b3',
          600: '#273A87', // Logo navy
          700: '#1f2e6e',
          800: '#172355',
          900: '#10193d',
        },
        accent: '#DAB56E',   // Logo gold — highlights & badges only, never text on white
        primary: '#273A87',  // Alias for brand-600
        success: '#16a34a',  // green-600
        danger: '#dc2626',   // red-600
        warning: '#d97706',  // amber-600
      },
      fontSize: {
        xs: ['0.75rem', { lineHeight: '1rem' }],       // 12px — secondary/caption info only
        sm: ['0.875rem', { lineHeight: '1.25rem' }],   // 14px — compact body
        base: ['1rem', { lineHeight: '1.5rem' }],      // 16px — base body
        lg: ['1.125rem', { lineHeight: '1.75rem' }],   // 18px — section subheading
        xl: ['1.25rem', { lineHeight: '1.75rem' }],    // 20px — card/page title
        '2xl': ['1.5rem', { lineHeight: '2rem' }],     // 24px — hero/metric
        '3xl': ['1.875rem', { lineHeight: '2.25rem' }],// 30px — display metric
        '4xl': ['2.25rem', { lineHeight: '2.5rem' }],  // 36px — large hero metric
      },
    },
  },
  plugins: [],
}
export default config
