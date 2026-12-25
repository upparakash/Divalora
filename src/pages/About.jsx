import PageSections from "../components/PageSections.jsx";
import Seo from "../components/Seo.jsx";
import { siteContent } from "../lib/siteConfig.js";
import "./About.css";

// Content and order are managed in Admin → Website → Pages → About.
export default function About() {
  const page = siteContent("page:about");
  return (
    <>
      <Seo title={page?.seo.title || "Our Story"} description={page?.seo.description} />
      <PageSections sections={page?.sections} placement="about" />
    </>
  );
}
