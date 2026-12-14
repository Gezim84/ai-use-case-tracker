-- Create the three demo users before running this file in a hosted project's SQL editor.
do $$
begin
  if (select count(*) from auth.users where email in (
    'manager@tracker.example', 'sam@tracker.example', 'nia@tracker.example'
  )) <> 3 then
    raise exception 'Create the three demo users before loading sample use cases';
  end if;
end;
$$;

insert into public.use_cases
  (id, user_id, title, problem, ai_tool, department_id, hours_saved_per_week, status, manager_comment)
select
  ('54d30000-0000-4000-8000-' || lpad(sample.n::text, 12, '0'))::uuid,
  authors.id,
  sample.title, sample.problem, sample.tool, departments.id, sample.hours, sample.status, sample.note
from (values
  (1,2,'Campaign brief drafts','Turn fictional campaign notes into a brief for review.','Claude','Marketing',3.5,'In use','Keep human approval before sharing.'),
  (2,2,'Content calendar outline','Group draft topics into weekly themes.','ChatGPT','Marketing',2,'In use',null),
  (3,2,'Interview prompts','Draft interview questions from public product information.','Gemini','Marketing',1,'Testing',null),
  (4,2,'Product FAQ outline','Suggest a structure for a public FAQ from published materials.','Claude','Marketing',1.5,'Idea',null),
  (5,3,'Expense review checklist','Draft a checklist from fictional expenses and dummy data.','Copilot','Finance',2.5,'In use',null),
  (6,3,'Variance explanations','Summarize the differences in sample budget data.','ChatGPT','Finance',4,'In use',null),
  (7,3,'Invoice follow-up draft','Draft follow-up wording for fictional overdue invoices.','Other','Finance',1,'Rejected','Manual templates cover this case.'),
  (8,3,'Spreadsheet formula hints','Suggest formulas for a sample reconciliation sheet.','Copilot','Finance',2,'Testing',null),
  (9,1,'Help desk reply drafts','Turn public troubleshooting steps into an answer template.','Gemini','IT',3,'In use',null),
  (10,1,'Onboarding checklist','Consolidate general IT onboarding steps into a checklist.','Claude','IT',2,'Idea',null)
) as sample(n, author, title, problem, tool, department, hours, status, note)
join auth.users as authors on authors.email = case sample.author
  when 1 then 'manager@tracker.example'
  when 2 then 'sam@tracker.example'
  when 3 then 'nia@tracker.example'
end
join public.departments on departments.name = sample.department
on conflict (id) do nothing;
