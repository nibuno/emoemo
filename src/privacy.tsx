import { createRoot } from "react-dom/client";
import SiteHeader from "./components/SiteHeader";
import SiteFooter from "./components/SiteFooter";

createRoot(document.getElementById("site-header")!).render(<SiteHeader />);
createRoot(document.getElementById("site-footer")!).render(<SiteFooter />);
