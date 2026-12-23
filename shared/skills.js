export const catalogue = {
  Design: [
    "logo design",
    "branding",
    "illustration",
    "graphic design",
    "posters",
    "UI design",
  ],
  Development: [
    "web design",
    "web development",
    "javascript",
    "mobile apps",
    "software",
    "WordPress",
  ],
  Photography: [
    "photography",
    "event photography",
    "wedding photography",
    "portraits",
    "photo editing",
  ],
  Marketing: ["social media", "SEO", "advertising"],
  Video: ["video editing", "videography", "animation"],
  Writing: ["copywriting", "translation", "proofreading"],
  Business: ["accounting", "bookkeeping", "data entry", "tax returns"],
  Other: ["event planning", "tailoring", "catering"],
  Education: ["tutoring", "maths", "English", "Shona", "Ndebele"],
  Trades: [
    "electrical work",
    "plumbing",
    "carpentry",
    "solar installation",
    "repairs",
  ],
  Home: ["cleaning", "gardening", "laundry"],
};
export const categories = Object.keys(catalogue);
export const aliases = new Map(
  Object.entries({
    logo: "logo design",
    logos: "logo design",
    website: "web design",
    websites: "web design",
    js: "javascript",
    photos: "photography",
    photographer: "photography",
    photoshoots: "photography",
    weddings: "event photography",
    wedding: "event photography",
    "wedding photography": "event photography",
    "event photographer": "event photography",
    copy: "copywriting",
    editing: "video editing",
    "edit videos": "video editing",
    "video editor": "video editing",
    accountant: "accounting",
    plumber: "plumbing",
    electrician: "electrical work",
    cleaner: "cleaning",
    tutor: "tutoring",
    math: "maths",
    optimisation: "seo",
    optimization: "seo",
  }),
);
export const key = (s) => {
  const n = s.trim().toLowerCase().replace(/\s+/g, " ");
  return aliases.get(n) || n;
};
export const vocabulary = [
  ...new Set([
    ...Object.values(catalogue).flat().map(key),
    ...aliases.values(),
  ]),
];
export const limit = 12,
  maxTag = 48;
export function extract(input) {
  const text = " " + input.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
  const skills = [
    ...new Set(
      [...vocabulary, ...aliases.keys()]
        .filter((t) => text.includes(" " + t + " "))
        .map(key),
    ),
  ].slice(0, limit);
  const groups = categories.filter(
    (c) =>
      catalogue[c].some((t) => skills.includes(key(t))) ||
      text.includes(" " + c.toLowerCase() + " "),
  );
  return { skills, categories: groups };
}
