import { PageHeader } from "@corelearn/ui/components/page-header";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";

/**
 * A destination that exists so navigation works, before its screen is built.
 *
 * Deliberately not a fake version of the real screen: it names the milestone
 * that delivers it, so a review can tell "not built yet" apart from "built and
 * broken". These are replaced wholesale, never extended.
 */
export function PlannedScreen({
  title,
  description,
  milestone,
  note,
}: {
  title: string;
  description: string;
  milestone: string;
  note?: string;
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState
        illustration={<NoCoursesIllustration />}
        title={`${title} arrives in ${milestone}`}
        body={
          note ??
          "The shell, navigation and data layer around this screen are already in place — the screen itself is next."
        }
      />
    </>
  );
}
