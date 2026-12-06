import { defineConfig } from 'vite';

// Relative assets work both at the project root and inside PR preview paths.
export default defineConfig({ base: './' });
