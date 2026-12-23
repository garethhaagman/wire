import { Badge } from "@wire/ui";
import { Link } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import { PageLayout } from "@/components/page-layout.js";
import { PageError, PageLoading } from "@/components/page-states.js";
import type { ChangelogEntry } from "@/lib/changelog.js";
import {
  CHANGELOG_MARKDOWN_URL,
  changelogMarkdown,
  entryAnchor,
  entryTypeLabel,
  formatEntryDate,
  groupByMonth,
} from "@/lib/changelog.js";
import { useChangelog } from "@/lib/content-queries.js";
import { usePage } from "@/lib/use-page.js";

const Entry = ({ entry }: { entry: ChangelogEntry }): React.JSX.Element => (
  <article className="grid gap-3 py-8 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-6">
    <div>
      <Badge className="rounded-md sm:sticky sm:top-28" variant="outline">
        <time dateTime={entry.date}>{formatEntryDate(entry.date)}</time>
      </Badge>
    </div>
    <div className="min-w-0">
      <h3
        className="scroll-mt-28 text-lg font-semibold tracking-tight"
        id={entryAnchor(entry)}
      >
        <Link className="underline-offset-4 hover:underline" to={entry.path}>
          {entry.title}
        </Link>
      </h3>
      <p className="text-muted-foreground mt-1 mb-4 text-xs">
        {entryTypeLabel(entry)} by {entry.author}
      </p>
      <Markdown pagePath={entry.path} source={entry.summary} />
    </div>
  </article>
);

export const ChangelogPage = (): React.JSX.Element => {
  const { data: entries, isError, refetch } = useChangelog();
  usePage("Changelog", entries !== undefined);

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (!entries) {
    return <PageLoading />;
  }
  return (
    <PageLayout
      markdown={changelogMarkdown(entries)}
      markdownUrl={CHANGELOG_MARKDOWN_URL}
      title="Changelog"
      trail={[{ label: "What changed in Wire" }]}
    >
      {groupByMonth(entries).map((month) => (
        <section className="not-first:mt-10" key={month.id}>
          <h2
            className="scroll-mt-28 text-xl font-semibold tracking-tight"
            id={month.id}
          >
            {month.label}
          </h2>
          <div className="divide-border divide-y">
            {month.entries.map((entry) => (
              <Entry entry={entry} key={entry.path} />
            ))}
          </div>
        </section>
      ))}
    </PageLayout>
  );
};
