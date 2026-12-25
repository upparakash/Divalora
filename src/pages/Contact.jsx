import Seo from "../components/Seo.jsx";
import LeadForm from "../components/LeadForm.jsx";
import "./Contact.css";

export default function Contact() {
  return (
    <div className="contact container">
      <Seo
        title="Contact Us"
        description="Get in touch with DIVELORA Client Services for product advice, orders, care and repairs."
      />
      <div className="contact__intro">
        <h1>Contact Us</h1>
        <p>
          Our Client Advisors are happy to help with product advice, availability, gifting, care and
          repairs. Leave us a message and we will reply on the phone number or email you prefer.
        </p>
      </div>
      <div className="contact__form">
        <LeadForm
          type="contact"
          messageLabel="How can we help?"
          messageRequired
          submitLabel="Send Message"
          successMessage="Thank you for reaching out. A DIVELORA Client Advisor will be in touch shortly."
        />
      </div>
    </div>
  );
}
