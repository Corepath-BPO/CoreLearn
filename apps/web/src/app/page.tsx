import { Features } from "@/components/landing/features";
import { Finale, Resolution } from "@/components/landing/finale";
import { Forgotten } from "@/components/landing/forgotten";
import { Hero } from "@/components/landing/hero";
import { Problem } from "@/components/landing/problem";
import { Reward } from "@/components/landing/reward";
import { Steps } from "@/components/landing/steps";
import { ScrollProgress } from "@/components/motion/scroll-progress";
import { Story } from "@/components/story/story";
import { getPricing } from "@/lib/get-pricing";

/** The close quotes the price staff set in the console; ask for it at most once a minute. */
export const revalidate = 60;

/**
 * The landing page, told as one story you scroll through: the mark, the
 * training nobody finished, the way back, how it works, what is in it, the
 * certificate at the end, and then daylight and the price.
 *
 * A server component. The chapters that move are client components, but
 * every word is still server-rendered HTML for search engines and first paint.
 */
export default async function LandingPage() {
  const pricing = await getPricing();
  return (
    <>
      <ScrollProgress />
      <Story
        night={
          <>
            <Hero />
            <Forgotten />
            <Problem />
            <Steps />
            <Features />
            <Reward />
            <Resolution />
          </>
        }
        day={<Finale {...pricing} />}
      />
    </>
  );
}
