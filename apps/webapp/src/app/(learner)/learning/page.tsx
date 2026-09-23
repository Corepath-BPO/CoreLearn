import type { Metadata } from "next";

import { MyLearning } from "@/features/learning/my-learning";

export const metadata: Metadata = {
  title: "My learning",
  description: "Everything assigned to you, and everything you started.",
};

export default function MyLearningPage() {
  return <MyLearning />;
}
