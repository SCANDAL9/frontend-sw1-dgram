import test from 'node:test';
import assert from 'node:assert/strict';

export type ProjectRole = 'owner' | 'editor' | 'viewer';

export interface Project {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  my_role?: ProjectRole | string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface ProjectMember {
  user_id: string;
  email: string;
  full_name: string;
  role: ProjectRole;
  joined_at?: string | null;
}

// 1. Validaciones de dominio de proyecto
function validateProjectCreate(payload: { name: string; description?: string | null }): { valid: boolean; error?: string } {
  const cleanName = payload.name.trim();
  if (!cleanName) {
    return { valid: false, error: 'El nombre del proyecto no puede estar vacío.' };
  }
  if (cleanName.length < 2) {
    return { valid: false, error: 'El nombre del proyecto debe tener al menos 2 caracteres.' };
  }
  return { valid: true };
}

// 2. Lógica de permisos y roles en frontend
function canChangeRole(currentUserRole: ProjectRole, targetMember: ProjectMember): boolean {
  if (currentUserRole !== 'owner') return false;
  if (targetMember.role === 'owner') return false; // El owner principal no puede ser cambiado
  return true;
}

function canRemoveMember(currentUserId: string, currentUserRole: ProjectRole, targetMember: ProjectMember): boolean {
  if (targetMember.role === 'owner') return false; // El owner no puede ser expulsado
  if (currentUserRole === 'owner') return true; // El owner puede expulsar a cualquiera
  if (currentUserId === targetMember.user_id) return true; // Un miembro puede auto-remover/abandonar
  return false;
}

// 3. Filtrado de proyectos
function filterProjects(projects: Project[], query: string): Project[] {
  const q = query.trim().toLowerCase();
  if (!q) return projects;
  return projects.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
  );
}

// 4. WebSocket close codes reconnection policy
function shouldReconnect(closeCode: number): boolean {
  const FATAL_AUTH_CODES = [4001, 4003];
  return !FATAL_AUTH_CODES.includes(closeCode);
}


test('ProjectValidation: validates project name requirements', () => {
  assert.equal(validateProjectCreate({ name: 'Alpha' }).valid, true);
  assert.equal(validateProjectCreate({ name: '  Sistema Core  ' }).valid, true);
  assert.equal(validateProjectCreate({ name: '' }).valid, false);
  assert.equal(validateProjectCreate({ name: ' ' }).valid, false);
  assert.equal(validateProjectCreate({ name: 'A' }).valid, false);
});

test('ProjectRBAC: owner can change non-owner roles but cannot alter owner role', () => {
  const editorMember: ProjectMember = {
    user_id: 'user-2',
    email: 'editor@test.com',
    full_name: 'Editor User',
    role: 'editor',
  };
  const ownerMember: ProjectMember = {
    user_id: 'user-1',
    email: 'owner@test.com',
    full_name: 'Owner User',
    role: 'owner',
  };

  // Owner puede cambiar el rol del editor
  assert.equal(canChangeRole('owner', editorMember), true);
  // Owner no puede cambiar su propio rol a través de esta vía
  assert.equal(canChangeRole('owner', ownerMember), false);
  // Editor o Viewer no pueden cambiar roles
  assert.equal(canChangeRole('editor', editorMember), false);
  assert.equal(canChangeRole('viewer', editorMember), false);
});

test('ProjectRBAC: removal permissions allow owner kick and self-leave', () => {
  const ownerId = 'user-owner';
  const collabId = 'user-collab';
  const strangerId = 'user-stranger';

  const ownerMember: ProjectMember = {
    user_id: ownerId,
    email: 'owner@test.com',
    full_name: 'Owner',
    role: 'owner',
  };

  const collabMember: ProjectMember = {
    user_id: collabId,
    email: 'collab@test.com',
    full_name: 'Collab',
    role: 'editor',
  };

  // Owner puede expulsar al colaborador
  assert.equal(canRemoveMember(ownerId, 'owner', collabMember), true);

  // Nadie puede expulsar al owner
  assert.equal(canRemoveMember(ownerId, 'owner', ownerMember), false);
  assert.equal(canRemoveMember(collabId, 'editor', ownerMember), false);

  // Colaborador puede auto-abandonar el proyecto
  assert.equal(canRemoveMember(collabId, 'editor', collabMember), true);

  // Colaborador no puede expulsar a otro colaborador
  assert.equal(canRemoveMember(strangerId, 'editor', collabMember), false);
});

test('ProjectFilter: correctly filters projects by name or description case-insensitively', () => {
  const sampleProjects: Project[] = [
    {
      id: 'p1',
      name: 'E-Commerce Platform',
      description: 'Microservices architecture with Stripe',
      owner_id: 'u1',
    },
    {
      id: 'p2',
      name: 'Banking Gateway',
      description: 'Core financial transactions and auditing',
      owner_id: 'u1',
    },
    {
      id: 'p3',
      name: 'Mobile App Backend',
      description: 'GraphQL server for Flutter client',
      owner_id: 'u2',
    },
  ];

  // Coincidencia por nombre
  const r1 = filterProjects(sampleProjects, 'banking');
  assert.equal(r1.length, 1);
  assert.equal(r1[0].id, 'p2');

  // Coincidencia por descripción
  const r2 = filterProjects(sampleProjects, 'stripe');
  assert.equal(r2.length, 1);
  assert.equal(r2[0].id, 'p1');

  // Insensibilidad a mayúsculas
  const r3 = filterProjects(sampleProjects, 'GRAPHQL');
  assert.equal(r3.length, 1);
  assert.equal(r3[0].id, 'p3');

  // Búsqueda vacía retorna todos
  const r4 = filterProjects(sampleProjects, '   ');
  assert.equal(r4.length, 3);

  // Sin coincidencias
  const r5 = filterProjects(sampleProjects, 'inexistente');
  assert.equal(r5.length, 0);
});

test('WebSocketPolicy: kicks with code 4003 terminate reconnect loops', () => {
  // Conexión normal cerrada con 1000 o 1006 debe reconectar
  assert.equal(shouldReconnect(1000), true);
  assert.equal(shouldReconnect(1006), true);

  // Código 4001 (no autenticado) y 4003 (acceso prohibido / expulsado) abortan reconexión
  assert.equal(shouldReconnect(4001), false);
  assert.equal(shouldReconnect(4003), false);
});
