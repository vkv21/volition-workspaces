import { Amenities } from "../sections/Amenities";
import { Contact } from "../sections/Contact";
import { Hero } from "../sections/Hero";
import { Spaces } from "../sections/Spaces";

interface HomeProps {
  need: string;
  onNeedChange: (v: string) => void;
}

export function Home({ need, onNeedChange }: HomeProps) {
  return (
    <>
      <Hero />
      <Amenities />
      <Spaces onEnquire={onNeedChange} />
      <Contact need={need} onNeedChange={onNeedChange} />
    </>
  );
}
