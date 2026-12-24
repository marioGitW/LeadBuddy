import type { Metadata } from "next";
import { type KbRuleDetails, listKbRules } from "@leadbuddy/db";
import { DeleteButton } from "@/components/form-dialog";
import { PageHeader } from "@/components/page-header";
import { requireUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";
import { RuleDialog } from "./rule-dialog";

export const metadata: Metadata = { title: "Прашања и теми | LeadBuddy" };

const SECTIONS = [
  {
    type: "faq",
    title: "Чести прашања",
    description: "Одговорите се користат кога купувач ќе го праша истото.",
    empty: "Сѐ уште нема прашања.",
  },
  {
    type: "never_auto",
    title: "Теми за човек",
    description: "Коментар на овие теми секогаш чека човек и никогаш не добива автоматски одговор.",
    empty: "Сѐ уште нема теми.",
  },
] as const;

export default async function RulesPage() {
  const user = await requireUser();
  const rules = await listKbRules(user.businessId, getDb());
  const canEdit = user.role === "owner";

  return (
    <div className="grid gap-8">
      <PageHeader
        title="Прашања и теми"
        description={
          canEdit
            ? "Што да се одговори, а што да чека човек."
            : "Само сопственикот може да ги менува прашањата и темите."
        }
      />
      {SECTIONS.map((section) => (
        <section key={section.type} aria-labelledby={section.type} className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id={section.type} className="text-lg font-semibold">
                {section.title}
              </h2>
              <p className="text-sm text-muted-foreground">{section.description}</p>
            </div>
            {canEdit ? <RuleDialog type={section.type} /> : null}
          </div>
          <RuleList
            rules={rules.filter((rule) => rule.type === section.type)}
            empty={section.empty}
            canEdit={canEdit}
          />
        </section>
      ))}
    </div>
  );
}

function RuleList({
  rules,
  empty,
  canEdit,
}: {
  rules: KbRuleDetails[];
  empty: string;
  canEdit: boolean;
}) {
  if (rules.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y rounded-md border">
      {rules.map((rule) => (
        <li key={rule.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="min-w-0 flex-1 basis-60 text-sm break-words">
            <p className="font-medium">{rule.topic}</p>
            {rule.answer ? <p className="text-muted-foreground">{rule.answer}</p> : null}
          </div>
          {canEdit ? (
            <div className="flex gap-2">
              <RuleDialog type={rule.type} rule={rule} />
              <DeleteButton url={`/api/kb-rules/${rule.id}`} name={rule.topic} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
