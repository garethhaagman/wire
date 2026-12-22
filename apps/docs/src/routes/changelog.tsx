import { Badge } from "@wire/ui";
import { Link } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import { PageFooter, PageTopBar } from "@/components/page-chrome.js";
import { PageError, PageLoading } from "@/components/page-states.js";
import { ReadingLayout } from "@/components/reading-layout.js";
import type { ChangelogEntry } from "@/lib/changelog.js";
import {
  CHANGELOG_MARKDOWN_URL,
  changelogMarkdown,
  entryAnchor,
  formatEntryDate,
  groupByMonth,
} from "@/lib/changelog.js";
import { useChangelog } from "@/lib/content-queries.js";
import { usePage } from "@/lib/use-page.js";

const Entry = ({ entry }: { entry: ChangelogEntry }): React.JSX.Element => (
  <article className="grid gap-3 py-8 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-6">
    <div>
      <Badge className="sm:sticky sm:top-28" variant="outline">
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
        {entry.type} by {entry.author}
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
    <ReadingLayout>
      <PageTopBar
        markdown={changelogMarkdown(entries)}
        markdownUrl={CHANGELOG_MARKDOWN_URL}
        trail={[{ label: "What changed in Wire" }]}
      />
      <h1 className="text-3xl font-semibold tracking-tight">Changelog</h1>
      {groupByMonth(entries).map((month) => (
        <section className="mt-10" key={month.id}>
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
      <PageFooter />
    </ReadingLayout>
  );
};
