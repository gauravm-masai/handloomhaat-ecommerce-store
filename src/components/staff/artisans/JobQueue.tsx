"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { cn } from "@/lib/cn";
import { formatCalendarDate, formatDayShort } from "@/lib/dates";
import { markReadyAction, respondToJobAction } from "@/modules/artisans/actions";
import { JOB_PAGE_SIZE, JOB_VIEWS, jobSearch, RESPONSE_MAX, type JobQuery } from "@/modules/artisans/job-rules";
import type { Job, JobQueue as Queue, JobScope } from "@/modules/artisans/jobs";
import { Dialog } from "../Dialog";
import { Alert, control, Note, PageHeading, Pager, Panel, Pill, td, textButton, th } from "../ui";

const PROBLEMS: Record<string, string> = {
  invalid: `Write a response of up to ${RESPONSE_MAX} characters.`,
  finished: "This job is no longer open, so the response was not saved.",
  conflict: "Someone else saved a response while you were writing. Theirs is shown above; yours is still in the box.",
  missing: "That job no longer exists.",
  denied: "You no longer have permission to do this. No changes were made.",
  server: "Something went wrong and nothing was saved. Try again.",
};
const STITCH_LABELS = { designs: "Design", necklines: "Neckline", sleeves: "Sleeves", linings: "Lining" } as const;

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

/** What happens to the order now that this piece is ready. */
function handOver(ref: string, waiting: number, startsAt: Date | null): string {
  if (waiting) return `${ref} is ready. ${waiting} more on this order still being made.`;
  if (!startsAt || startsAt.getTime() <= Date.now() + 1000) return `${ref} is ready. Packing now starts automatically.`;
  return `${ref} is ready. Packing starts automatically at ${clock.format(startsAt)}.`;
}

const state = (job: Job) => (job.state === "READY" ? "Ready" : job.overdue ? "Overdue" : "Assigned");
const work = (job: Job) => [job.stitching ? "Blouse stitching" : "", job.customColour ? "Custom colour" : ""].filter(Boolean).join(", ");

type QueueProps = { queue: Queue; scope: JobScope; actorName: string; labels: Record<string, string> };

export function JobQueue({ queue, scope, actorName, labels }: QueueProps) {
  const router = useRouter();
  const path = usePathname();
  const { query, jobs, total, page, pages, makers } = queue;
  const [openId, setOpenId] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);

  const all = scope === "all";
  const go = (changes: Partial<JobQuery>) => {
    // Any move cancels a search still waiting to be sent, or it would undo this one.
    clearTimeout(debounce.current);
    startTransition(() => router.replace(`${path}${jobSearch({ ...query, q: search, page: 1, ...changes })}`, { scroll: false }));
  };
  const clear = () => {
    setSearch("");
    go({ q: "", view: "", maker: "" });
  };
  const filtered = Boolean(query.q || query.view || query.maker);
  // Read from the rows each time, so a refreshed record is what the window shows.
  const selected = jobs.find((j) => j.id === openId);

  return (
    <>
      <PageHeading title={all ? "Production jobs" : "My work"} />
      <p role="status" className={notice ? "type-label mb-4 rounded-control border border-peacock bg-sage p-3 text-peacock" : "sr-only"}>
        {notice}
      </p>
      <Panel>
        <div className="flex flex-wrap gap-3 p-4">
          <input
            type="search"
            aria-label="Search item or job number"
            placeholder={all ? "Search item, maker or job number" : "Search item or job number"}
            value={search}
            maxLength={100}
            onChange={(e) => {
              const q = e.target.value;
              setSearch(q);
              clearTimeout(debounce.current);
              debounce.current = setTimeout(() => go({ q }), 300);
            }}
            className={cn(control, "min-w-56 flex-1")}
          />
          {all ? (
            <select aria-label="Maker" value={query.maker} onChange={(e) => go({ maker: e.target.value })} className={control}>
              <option value="">All makers</option>
              {makers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          ) : null}
          <select aria-label="Job status" value={query.view} onChange={(e) => go({ view: e.target.value as JobQuery["view"] })} className={control}>
            <option value="">All jobs</option>
            {Object.entries(JOB_VIEWS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
          <button type="button" className={textButton} onClick={clear}>
            Clear
          </button>
        </div>

        {jobs.length === 0 ? (
          <div className="flex flex-col items-center gap-3 border-t border-parchment p-10 text-center">
            <p className="type-body">{filtered ? "No jobs match these filters." : "There is no made-to-order work yet."}</p>
            {filtered ? (
              <Button variant="secondary" onClick={clear}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className={cn("relative overflow-x-auto", pending && "opacity-60")} aria-busy={pending || undefined}>
            <table className="w-full border-collapse">
              <caption className="sr-only">Made-to-order jobs</caption>
              <thead className="bg-sage">
                <tr>
                  <th scope="col" className={th}>Job</th>
                  <th scope="col" className={th}>Item</th>
                  {all ? <th scope="col" className={th}>Maker</th> : null}
                  <th scope="col" className={th}>Due</th>
                  <th scope="col" className={th}>Status</th>
                  <th scope="col" className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-t border-parchment hover:bg-sage/40">
                    <td className={td}>
                      <span className="block font-semibold whitespace-nowrap">{job.ref}</span>
                      <span className="block text-muted whitespace-nowrap">{job.orderRef}</span>
                    </td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <span className="relative block h-15 w-12 shrink-0 overflow-hidden rounded-control bg-sage">
                          {job.image ? <CatalogImage src={job.image.url} srcSet={job.image.srcSet} alt="" fill sizes="48px" className="object-cover" /> : null}
                        </span>
                        <span>
                          <span className="block font-semibold">{job.item}</span>
                          <span className="block text-muted">
                            {work(job)} · Quantity {job.quantity}
                          </span>
                        </span>
                      </div>
                    </td>
                    {all ? <td className={td}>{job.maker}</td> : null}
                    <td className={cn(td, "whitespace-nowrap")}>{formatCalendarDate(job.due)}</td>
                    <td className={td}>
                      <Pill tone={job.overdue ? "off" : "plain"}>{state(job)}</Pill>
                      {job.response ? <span className="mt-1 block text-muted">Response recorded</span> : null}
                    </td>
                    <td className={cn(td, "text-right")}>
                      <button
                        type="button"
                        className={textButton}
                        aria-label={`Open ${job.ref}`}
                        onClick={() => {
                          setNotice("");
                          setOpenId(job.id);
                        }}
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total ? <Pager page={page} pages={pages} total={total} size={JOB_PAGE_SIZE} onPage={(n) => go({ page: n })} /> : null}
      </Panel>

      {selected ? (
        <JobDialog
          key={selected.id}
          job={selected}
          scope={scope}
          actorName={actorName}
          labels={labels}
          onClose={() => setOpenId("")}
          onStale={() => router.refresh()}
          onSaved={(message) => {
            setOpenId("");
            setNotice(message);
          }}
        />
      ) : null}
    </>
  );
}

type DialogProps = { job: Job; scope: JobScope; actorName: string; labels: Record<string, string>; onClose: () => void; onStale: () => void; onSaved: (message: string) => void };

function JobDialog({ job, scope, actorName, labels, onClose, onStale, onSaved }: DialogProps) {
  const [confirming, setConfirming] = useState(false);
  const [text, setText] = useState(job.response?.text ?? "");
  const [problem, setProblem] = useState("");
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setProblem("");
      try {
        const result = await respondToJobAction(scope, job.id, text, job.response?.text ?? "");
        if (result.ok) return onSaved(`Response saved on ${job.ref}.`);
        setProblem(PROBLEMS[result.problem]);
        if (result.problem === "conflict" || result.problem === "finished") onStale();
      } catch {
        setProblem(PROBLEMS.server);
      }
    });

  const finish = () =>
    start(async () => {
      setProblem("");
      try {
        const result = await markReadyAction(scope, job.id);
        if (result.ok) return onSaved(handOver(job.ref, result.waiting, result.startsAt));
        setProblem(PROBLEMS[result.problem]);
        if (result.problem === "finished") onStale();
      } catch {
        setProblem(PROBLEMS.server);
      }
      setConfirming(false);
    });

  const facts: [string, string][] = [
    ["Order", job.orderRef],
    ["Maker", job.maker],
    ["Quantity", String(job.quantity)],
    ["Promised delivery", formatCalendarDate(job.due)],
    ["Status", state(job)],
    ...(job.stitching ?? []).map(([key, value]): [string, string] => [STITCH_LABELS[key], value]),
  ];

  return (
    <Dialog title={job.ref} onClose={onClose}>
      <p className="type-body font-semibold">{job.item}</p>
      <dl className="type-label grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="font-semibold">{job.customColour ? "Custom shade" : "Colour"}</dt>
        <dd className="flex items-center gap-2">
          {job.swatch ? <span aria-hidden="true" className="size-5 rounded-control border border-field-border" style={{ backgroundColor: job.swatch }} /> : null}
          {job.colour || "Not recorded"}
        </dd>
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-semibold">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {job.measurements.length ? (
        <section aria-label="Measurements">
          <h3 className="type-label mb-2 font-semibold text-peacock">Blouse measurements, in inches</h3>
          <dl className="type-label grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 sm:grid-cols-[1fr_auto_1fr_auto]">
            {job.measurements.map((m) => (
              <div key={m.key} className="contents">
                <dt>{labels[m.key]}</dt>
                <dd className="font-semibold">{m.inches}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {job.instructions ? <Note>Special instructions: {job.instructions}</Note> : null}

      {job.response ? (
        <Note>
          {job.response.text}
          {job.response.by && job.response.at ? <span className="mt-1 block text-muted">Recorded by {job.response.by}, {formatDayShort(new Date(job.response.at))}</span> : null}
        </Note>
      ) : null}
      {problem ? <Alert>{problem}</Alert> : null}

      {job.ready ? (
        <Note>
          Marked ready{job.ready.by ? ` by ${job.ready.by}` : ""}, {formatDayShort(new Date(job.ready.at))} at {clock.format(new Date(job.ready.at))}.
        </Note>
      ) : null}

      {job.state === "ASSIGNED" && confirming ? (
        <section aria-label="Confirm ready" className="flex flex-col gap-3">
          <p className="type-body">
            Mark {job.ref} ready, quantity {job.quantity}? This is recorded as {actorName} and cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Back
            </Button>
            <Button variant="accent" pending={pending} pendingLabel="Saving…" onClick={finish}>
              Confirm ready
            </Button>
          </div>
        </section>
      ) : job.state === "ASSIGNED" ? (
        <>
          <label className="type-label flex flex-col gap-2 font-medium">
            Maker&rsquo;s response (optional)
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={RESPONSE_MAX} rows={3} className={cn(control, "py-2 font-normal")} />
          </label>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={onClose}>
              Close window
            </Button>
            <Button variant="secondary" disabled={!text.trim() || text.trim() === job.response?.text} pending={pending} pendingLabel="Saving…" onClick={save}>
              Save response
            </Button>
            <Button
              variant="accent"
              onClick={() => {
                setProblem("");
                setConfirming(true);
              }}
            >
              Mark ready
            </Button>
          </div>
        </>
      ) : null}
    </Dialog>
  );
}
