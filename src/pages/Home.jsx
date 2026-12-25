import PageSections from "../components/PageSections.jsx";
import Seo from "../components/Seo.jsx";
import { siteContent, siteSettings } from "../lib/siteConfig.js";
import { organizationJsonLd } from "../lib/structuredData.js";
import "./Home.css";

// Content and order are managed in Admin → Website → Pages → Home.
export default function Home() {
  const page = siteContent("page:home");
  return (
    <>
      <Seo title={page?.seo.title} description={page?.seo.description} jsonLd={organizationJsonLd(window.location.origin, siteSettings())} />
      <PageSections sections={page?.sections} placement="home" />
    </>
  );
}
