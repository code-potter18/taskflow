const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

// GET /api/dashboard
router.get('/', authenticate, (req, res) => {
  const userId = req.user.id;
  const now = new Date().toISOString();

  // Get user's projects
  const memberships = db.get('project_members').filter({ user_id: userId }).value();
  const projectIds = memberships.map(m => m.project_id);
  const projects = db.get('projects').filter(p => projectIds.includes(p.id)).value();

  // Get all tasks in user's projects
  const allProjectTasks = db.get('tasks').filter(t => projectIds.includes(t.project_id)).value();

  // Tasks assigned to the user
  const myTasks = allProjectTasks.filter(t => t.assigned_to === userId);
  const overdueMyTasks = myTasks.filter(t => t.due_date && t.due_date < now && t.status !== 'done');

  // Overall stats
  const totalTasks = allProjectTasks.length;
  const doneTasks = allProjectTasks.filter(t => t.status === 'done').length;
  const inProgressTasks = allProjectTasks.filter(t => t.status === 'in_progress').length;
  const overdueTasks = allProjectTasks.filter(t => t.due_date && t.due_date < now && t.status !== 'done');

  // Recent tasks (last 10 updated)
  const recentTasks = [...allProjectTasks]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, 10)
    .map(task => {
      const project = projects.find(p => p.id === task.project_id);
      const assignee = task.assigned_to ? db.get('users').find({ id: task.assigned_to }).value() : null;
      return {
        ...task,
        project_name: project?.name,
        project_color: project?.color,
        is_overdue: !!(task.due_date && task.due_date < now && task.status !== 'done'),
        assignee: assignee ? { id: assignee.id, name: assignee.name, avatar: assignee.avatar } : null
      };
    });

  // Project summaries
  const projectSummaries = projects.map(project => {
    const tasks = allProjectTasks.filter(t => t.project_id === project.id);
    const myRole = memberships.find(m => m.project_id === project.id)?.role;
    return {
      id: project.id,
      name: project.name,
      color: project.color,
      my_role: myRole,
      total: tasks.length,
      done: tasks.filter(t => t.status === 'done').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      overdue: tasks.filter(t => t.due_date && t.due_date < now && t.status !== 'done').length
    };
  });

  // Status breakdown
  const statusBreakdown = {
    todo: allProjectTasks.filter(t => t.status === 'todo').length,
    in_progress: inProgressTasks,
    review: allProjectTasks.filter(t => t.status === 'review').length,
    done: doneTasks
  };

  // Priority breakdown
  const priorityBreakdown = {
    urgent: allProjectTasks.filter(t => t.priority === 'urgent').length,
    high: allProjectTasks.filter(t => t.priority === 'high').length,
    medium: allProjectTasks.filter(t => t.priority === 'medium').length,
    low: allProjectTasks.filter(t => t.priority === 'low').length
  };

  res.json({
    stats: {
      total_projects: projects.length,
      total_tasks: totalTasks,
      done_tasks: doneTasks,
      in_progress_tasks: inProgressTasks,
      overdue_tasks: overdueTasks.length,
      my_tasks: myTasks.length,
      my_overdue_tasks: overdueMyTasks.length,
      completion_rate: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0
    },
    status_breakdown: statusBreakdown,
    priority_breakdown: priorityBreakdown,
    recent_tasks: recentTasks,
    projects: projectSummaries,
    overdue_tasks: overdueTasks.slice(0, 5).map(task => {
      const project = projects.find(p => p.id === task.project_id);
      return { ...task, project_name: project?.name, project_color: project?.color };
    })
  });
});

module.exports = router;