import type { Config } from 'tailwindcss'
import defaultTheme from 'tailwindcss/defaultTheme'

// Mesmos nomes de cor do Agzap Aplicativo (background, card, primary...).
// Os valores ficam em variáveis CSS em app/assets/css/tailwind.css.
export default <Partial<Config>>{
  darkMode: 'class',
  // O módulo já lê pages, components, layouts etc.; constants (cores dos
  // status) fica de fora por padrão e as classes de lá sumiam do CSS.
  content: ['./app/constants/**/*.ts'],
  theme: {
    extend: {
      fontFamily: {
        // Site público (layout default). O painel segue com a fonte do sistema.
        marca: ['"Inter Variable"', 'Inter', ...defaultTheme.fontFamily.sans]
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))'
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))'
      }
    }
  }
}
