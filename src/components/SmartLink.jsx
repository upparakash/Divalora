import { Link } from "react-router-dom";

// Internal paths use the router; external links (https://, mailto:, tel:)
// open normally — so staff can point a button anywhere from the admin.
export default function SmartLink({ to, children, ...rest }) {
  if (!to) return <span {...rest}>{children}</span>;
  if (/^(https?:|mailto:|tel:)/i.test(to)) {
    const external = to.startsWith("http");
    return (
      <a href={to} {...rest} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {children}
      </a>
    );
  }
  return (
    <Link to={to} {...rest}>
      {children}
    </Link>
  );
}
