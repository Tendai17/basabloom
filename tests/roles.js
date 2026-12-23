export const basics = {
  given: "Tariro",
  surname: "Moyo",
  display: "Creative Studio",
  area: "Avondale",
  city: "Harare",
  description: "I work with small organisations on creative projects.",
  mode: "Both",
};
export const provider = {
  ...basics,
  services: "Brand design",
  title: "Designer",
  categories: ["Design"],
  skills: ["logo design"],
  experience: "Intermediate",
  languages: "English",
  areas: "Harare",
  usual: "Weekdays",
  frequency: "Immediate",
  quick: true,
};
export const individual = {
  ...basics,
  business: false,
  communication: "Inbox",
  notifications: true,
  interests: "Brand design",
};
export const finish = (values) => ({ step: 3, finish: true, values });
