export const statuses = ['Idea', 'Testing', 'In use', 'Rejected']
export const tools = ['ChatGPT', 'Claude', 'Copilot', 'Gemini', 'Other']

export function dashboardMetrics(cases, departments) {
  const byStatus = Object.fromEntries(statuses.map(status => [status, 0]))
  const byTool = Object.fromEntries(tools.map(tool => [tool, { count: 0, hours: 0 }]))
  const byDepartment = Object.fromEntries(departments.map(({ id }) => [id, 0]))
  let hours = 0

  for (const record of cases) {
    byStatus[record.status]++
    byTool[record.ai_tool].count++
    if (record.status === 'In use') {
      const saved = Number(record.hours_saved_per_week)
      hours += saved
      byDepartment[record.department_id] += saved
      byTool[record.ai_tool].hours += saved
    }
  }

  return {
    hours, byStatus, byDepartment,
    rankedTools: Object.entries(byTool).sort((a, b) => b[1].count - a[1].count),
  }
}
