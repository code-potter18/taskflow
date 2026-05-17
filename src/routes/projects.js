const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');
const db = require('../db');
const { authenticate, requireProjectAdmin, requireProjectMember } = require('../middleware/auth');

// GET /api/projects - list all projects for user
router.get('/', authenticate, (req, res) => {
  const memberships = db.get('project_members').filter({ user_id: req.user.id }).value();
  const projectIds = memberships.map(m => m.project_id);
  const projects = db.get('projects')
    .filter(p => projectIds.includes(p.id))
    .value()
    .map(project => {
      const members = db.get('project_members').filter({ project_id: project.id }).value();
      const tasks = db.get('tasks').filter({ project_id: project.id }).value();
      const myRole = memberships.find(m => m.project_id === project.id)?.role;
      return {
        ...project,
        member_count: members.length,
        task_count: tasks.length,
        completed_tasks: tasks.filter(t => t.status === 'done').length,
        my_role: myRole
      };
    });
  res.json({ projects });
});

// POST /api/projects - create project
router.post('/', authenticate, [
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Project name required (2-100 chars)'),
  body('description').optional().trim().isLength({ max: 500 }),
  body('color').optional().matches(/^#[0-9A-Fa-f]{6}$/),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, description, color } = req.body;
  const colors = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899'];
  const project = {
    id: uuidv4(),
    name,
    description: description || '',
    color: color || colors[Math.floor(Math.random() * colors.length)],
    created_by: req.user.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  db.get('projects').push(project).write();

  // Creator becomes admin
  db.get('project_members').push({
    id: uuidv4(),
    project_id: project.id,
    user_id: req.user.id,
    role: 'admin',
    joined_at: new Date().toISOString()
  }).write();

  res.status(201).json({ project: { ...project, my_role: 'admin', member_count: 1, task_count: 0, completed_tasks: 0 } });
});

// GET /api/projects/:projectId
router.get('/:projectId', authenticate, requireProjectMember, (req, res) => {
  const project = db.get('projects').find({ id: req.params.projectId }).value();
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const members = db.get('project_members').filter({ project_id: project.id }).value().map(m => {
    const user = db.get('users').find({ id: m.user_id }).value();
    return { ...m, user: user ? { id: user.id, name: user.name, email: user.email, avatar: user.avatar } : null };
  });
  const tasks = db.get('tasks').filter({ project_id: project.id }).value();

  res.json({
    project: {
      ...project,
      members,
      task_count: tasks.length,
      completed_tasks: tasks.filter(t => t.status === 'done').length,
      my_role: req.projectRole
    }
  });
});

// PUT /api/projects/:projectId
router.put('/:projectId', authenticate, requireProjectMember, requireProjectAdmin, [
  body('name').optional().trim().isLength({ min: 2, max: 100 }),
  body('description').optional().trim().isLength({ max: 500 }),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, description, color } = req.body;
  const updates = { updated_at: new Date().toISOString() };
  if (name) updates.name = name;
  if (description !== undefined) updates.description = description;
  if (color) updates.color = color;

  db.get('projects').find({ id: req.params.projectId }).assign(updates).write();
  const updated = db.get('projects').find({ id: req.params.projectId }).value();
  res.json({ project: updated });
});

// DELETE /api/projects/:projectId
router.delete('/:projectId', authenticate, requireProjectMember, requireProjectAdmin, (req, res) => {
  const { projectId } = req.params;
  db.get('projects').remove({ id: projectId }).write();
  db.get('project_members').remove({ project_id: projectId }).write();
  db.get('tasks').remove({ project_id: projectId }).write();
  res.json({ message: 'Project deleted' });
});

// POST /api/projects/:projectId/members - invite member
router.post('/:projectId/members', authenticate, requireProjectMember, requireProjectAdmin, [
  body('email').isEmail().normalizeEmail(),
  body('role').isIn(['admin', 'member']),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, role } = req.body;
  const { projectId } = req.params;

  const invitee = db.get('users').find({ email }).value();
  if (!invitee) return res.status(404).json({ error: 'User not found. They must sign up first.' });

  const existing = db.get('project_members').find({ project_id: projectId, user_id: invitee.id }).value();
  if (existing) return res.status(409).json({ error: 'User is already a member' });

  const membership = {
    id: uuidv4(),
    project_id: projectId,
    user_id: invitee.id,
    role,
    joined_at: new Date().toISOString()
  };
  db.get('project_members').push(membership).write();

  res.status(201).json({
    member: {
      ...membership,
      user: { id: invitee.id, name: invitee.name, email: invitee.email, avatar: invitee.avatar }
    }
  });
});

// PUT /api/projects/:projectId/members/:userId - change role
router.put('/:projectId/members/:userId', authenticate, requireProjectMember, requireProjectAdmin, [
  body('role').isIn(['admin', 'member']),
], (req, res) => {
  const { projectId, userId } = req.params;
  if (userId === req.user.id) return res.status(400).json({ error: 'Cannot change your own role' });

  db.get('project_members').find({ project_id: projectId, user_id: userId }).assign({ role: req.body.role }).write();
  res.json({ message: 'Role updated' });
});

// DELETE /api/projects/:projectId/members/:userId
router.delete('/:projectId/members/:userId', authenticate, requireProjectMember, requireProjectAdmin, (req, res) => {
  const { projectId, userId } = req.params;
  if (userId === req.user.id) return res.status(400).json({ error: 'Cannot remove yourself' });

  db.get('project_members').remove({ project_id: projectId, user_id: userId }).write();
  res.json({ message: 'Member removed' });
});

module.exports = router;