const express = require('express');
const router = express.Router({ mergeParams: true });
const crypto = require('crypto')
const { body, validationResult } = require('express-validator');
const db = require('../db');
const { authenticate, requireProjectMember, requireProjectAdmin } = require('../middleware/auth');

// GET /api/projects/:projectId/tasks
router.get('/', authenticate, requireProjectMember, (req, res) => {
  const { projectId } = req.params;
  const { status, priority, assignee, overdue } = req.query;

  let tasks = db.get('tasks').filter({ project_id: projectId }).value();

  if (status) tasks = tasks.filter(t => t.status === status);
  if (priority) tasks = tasks.filter(t => t.priority === priority);
  if (assignee) tasks = tasks.filter(t => t.assigned_to === assignee);
  if (overdue === 'true') {
    const now = new Date().toISOString();
    tasks = tasks.filter(t => t.due_date && t.due_date < now && t.status !== 'done');
  }

  tasks = tasks.map(task => enrichTask(task));
  res.json({ tasks });
});

// POST /api/projects/:projectId/tasks
router.post('/', authenticate, requireProjectMember, [
  body('title').trim().isLength({ min: 1, max: 200 }).withMessage('Title required (1-200 chars)'),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  body('status').optional().isIn(['todo', 'in_progress', 'review', 'done']),
  body('due_date').optional().isISO8601(),
  body('assigned_to').optional().isUUID(),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, description, priority, status, due_date, assigned_to } = req.body;
  const { projectId } = req.params;

  // Validate assignee is a project member
  if (assigned_to) {
    const membership = db.get('project_members').find({ project_id: projectId, user_id: assigned_to }).value();
    if (!membership) return res.status(400).json({ error: 'Assignee must be a project member' });
  }

  const task = {
    id: crypto.randomUUID()
    project_id: projectId,
    title,
    description: description || '',
    priority: priority || 'medium',
    status: status || 'todo',
    due_date: due_date || null,
    assigned_to: assigned_to || null,
    created_by: req.user.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  db.get('tasks').push(task).write();
  res.status(201).json({ task: enrichTask(task) });
});

// GET /api/projects/:projectId/tasks/:taskId
router.get('/:taskId', authenticate, requireProjectMember, (req, res) => {
  const task = db.get('tasks').find({ id: req.params.taskId, project_id: req.params.projectId }).value();
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json({ task: enrichTask(task) });
});

// PUT /api/projects/:projectId/tasks/:taskId
router.put('/:taskId', authenticate, requireProjectMember, [
  body('title').optional().trim().isLength({ min: 1, max: 200 }),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
  body('status').optional().isIn(['todo', 'in_progress', 'review', 'done']),
  body('due_date').optional({ nullable: true, checkFalsy: true }).isISO8601(),
  body('assigned_to').optional({ nullable: true }),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { taskId, projectId } = req.params;
  const task = db.get('tasks').find({ id: taskId, project_id: projectId }).value();
  if (!task) return res.status(404).json({ error: 'Task not found' });

  // Members can only update their own tasks or tasks assigned to them (admins can update any)
  const isAdmin = req.projectRole === 'admin';
  const isCreator = task.created_by === req.user.id;
  const isAssignee = task.assigned_to === req.user.id;
  if (!isAdmin && !isCreator && !isAssignee) {
    return res.status(403).json({ error: 'Only admins, task creators, or assignees can update tasks' });
  }

  const allowed = ['title', 'description', 'priority', 'status', 'due_date', 'assigned_to'];
  const updates = { updated_at: new Date().toISOString() };
  allowed.forEach(field => {
    if (req.body[field] !== undefined) updates[field] = req.body[field] || null;
  });

  db.get('tasks').find({ id: taskId }).assign(updates).write();
  const updated = db.get('tasks').find({ id: taskId }).value();
  res.json({ task: enrichTask(updated) });
});

// DELETE /api/projects/:projectId/tasks/:taskId
router.delete('/:taskId', authenticate, requireProjectMember, (req, res) => {
  const { taskId, projectId } = req.params;
  const task = db.get('tasks').find({ id: taskId, project_id: projectId }).value();
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const isAdmin = req.projectRole === 'admin';
  const isCreator = task.created_by === req.user.id;
  if (!isAdmin && !isCreator) {
    return res.status(403).json({ error: 'Only admins or task creators can delete tasks' });
  }

  db.get('tasks').remove({ id: taskId }).write();
  res.json({ message: 'Task deleted' });
});

// POST /api/projects/:projectId/tasks/:taskId/comments
router.post('/:taskId/comments', authenticate, requireProjectMember, [
  body('content').trim().isLength({ min: 1, max: 1000 }),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { taskId, projectId } = req.params;
  const task = db.get('tasks').find({ id: taskId, project_id: projectId }).value();
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const comment = {
    id: uuidv4(),
    task_id: taskId,
    user_id: req.user.id,
    content: req.body.content,
    created_at: new Date().toISOString()
  };

  db.get('task_comments').push(comment).write();
  const user = req.user;
  res.status(201).json({
    comment: { ...comment, user: { id: user.id, name: user.name, avatar: user.avatar } }
  });
});

// GET /api/projects/:projectId/tasks/:taskId/comments
router.get('/:taskId/comments', authenticate, requireProjectMember, (req, res) => {
  const comments = db.get('task_comments').filter({ task_id: req.params.taskId }).value().map(c => {
    const user = db.get('users').find({ id: c.user_id }).value();
    return { ...c, user: user ? { id: user.id, name: user.name, avatar: user.avatar } : null };
  });
  res.json({ comments });
});

function enrichTask(task) {
  const assignee = task.assigned_to ? db.get('users').find({ id: task.assigned_to }).value() : null;
  const creator = db.get('users').find({ id: task.created_by }).value();
  const isOverdue = task.due_date && task.due_date < new Date().toISOString() && task.status !== 'done';

  return {
    ...task,
    is_overdue: !!isOverdue,
    assignee: assignee ? { id: assignee.id, name: assignee.name, avatar: assignee.avatar } : null,
    creator: creator ? { id: creator.id, name: creator.name, avatar: creator.avatar } : null,
  };
}

module.exports = router;