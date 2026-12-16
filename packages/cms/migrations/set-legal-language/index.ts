import { at, defineMigration, setIfMissing } from "sanity/migrate";

export default defineMigration({
  title: "Set the language of the English legal page and its draft",
  documentTypes: ["legalPage"],
  filter: '!defined(language) && !(_id in path("versions.**"))',
  migrate: {
    document() {
      return at("language", setIfMissing("en"));
    },
  },
});
