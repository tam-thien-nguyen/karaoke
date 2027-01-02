/** What Chromium 79 on LG TVs from 2021 needs, and what Next.js does not translate for it. */
const config = {
  plugins: {
    // It drops everything inside `@layer`, which is all of Tailwind.
    "@csstools/postcss-cascade-layers": {},
    // It does not know `padding-inline` and its relatives.
    "postcss-logical": {},
  },
};

export default config;
