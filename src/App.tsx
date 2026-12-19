import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Footer } from "./sections/Footer";
import { Header } from "./sections/Header";
import { Home } from "./pages/Home";
import { Events } from "./pages/Events";
import { Admin } from "./pages/Admin";
import { Members } from "./pages/Members";

/** Scrolls to the #hash target after navigation, or to the top on a plain page change. */
function ScrollToHash() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export default function App() {
  const [need, setNeed] = useState("");
  return (
    <>
      <ScrollToHash />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home need={need} onNeedChange={setNeed} />} />
          <Route path="/events" element={<Events />} />
          <Route path="/members" element={<Members />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Home need={need} onNeedChange={setNeed} />} />
        </Routes>
      </main>
      <Footer />
    </>
  );
}
