import test from 'node:test';
import assert from 'node:assert/strict';

export interface DBAttribute {
  name: string;
  type: string;
  isPk?: boolean;
  isFk?: boolean;
  visibility?: '+' | '-' | '#' | '~';
}

export interface DBEntity {
  id: string;
  name: string;
  attributes: DBAttribute[];
  position: { x: number; y: number };
  width?: number;
  height?: number;
  packageId?: string;
  elementType?: 'class' | 'interface' | 'abstract_class' | 'enum';
  stereotype?: string;
  isAbstract?: boolean;
}

export interface DBRelation {
  id: string;
  sourceId: string;
  targetId: string;
  type: string;
  name?: string | null;
  sourceRole?: string | null;
  targetRole?: string | null;
  sourceMultiplicity?: string | null;
  targetMultiplicity?: string | null;
  sourceColumn?: string;
  targetColumn?: string;
  associationClassId?: string | null;
}

export interface Command {
  command_id: string;
  command_type: string;
  board_id: string;
  user_id: string;
  model_version: number;
  payload: Record<string, any>;
}

// Pure Domain Engine representing DiagramService logic
export class DiagramDomainEngine {
  entities: DBEntity[] = [];
  relations: DBRelation[] = [];
  packages: { id: string; name: string }[] = [];
  version = 0;

  applyCommand(cmd: Command): void {
    const raw = cmd.payload as any;
    const p: any = {
      ...raw,
      entity_id: raw.entity_id ?? raw.class_id,
      entity_name: raw.entity_name ?? raw.class_name,
      columns: raw.columns ?? raw.attributes,
      column_name: raw.column_name ?? raw.attribute_name,
      column_changes: raw.column_changes ?? raw.attribute_changes,
      source_entity_id: raw.source_entity_id ?? raw.source_class_id,
      target_entity_id: raw.target_entity_id ?? raw.target_class_id,
      relation_type: raw.relation_type ?? raw.association_type,
      source_column: raw.source_column ?? raw.source_attribute,
      target_column: raw.target_column ?? raw.target_attribute,
      relation_id: raw.relation_id ?? raw.association_id,
      package_id: raw.package_id ?? raw.packageId,
      package_name: raw.package_name ?? raw.packageName ?? raw.name,
      source_role: raw.source_role ?? raw.sourceRole,
      target_role: raw.target_role ?? raw.targetRole,
      source_multiplicity: raw.source_multiplicity ?? raw.sourceMultiplicity,
      target_multiplicity: raw.target_multiplicity ?? raw.targetMultiplicity,
    };

    const m: Record<string, string> = {
      CREATE_CLASS: 'CREATE_ENTITY', DELETE_CLASS: 'DELETE_ENTITY',
      UPDATE_CLASS: 'UPDATE_ENTITY', MOVE_CLASS: 'MOVE_ENTITY',
      ADD_ATTRIBUTE: 'ADD_COLUMN', UPDATE_ATTRIBUTE: 'UPDATE_COLUMN', DELETE_ATTRIBUTE: 'DELETE_COLUMN',
      CREATE_ASSOCIATION: 'CREATE_RELATION', UPDATE_ASSOCIATION: 'UPDATE_RELATION', DELETE_ASSOCIATION: 'DELETE_RELATION',
      RESIZE_CLASS: 'RESIZE_ENTITY',
    };
    const t = m[cmd.command_type] ?? cmd.command_type;

    switch (t) {
      case 'CREATE_ENTITY': {
        const id = p.entity_id!;
        const idx = this.entities.findIndex(e => e.id === id);
        const next: DBEntity = {
          id,
          name: p.entity_name!,
          attributes: (p.columns || []) as DBAttribute[],
          position: p.position || { x: 100, y: 100 },
          elementType: p.element_type || p.elementType,
          stereotype: p.stereotype,
          isAbstract: !!(p.is_abstract || p.isAbstract),
        };
        if (idx >= 0) {
          this.entities[idx] = next;
        } else {
          this.entities.push(next);
        }
        break;
      }

      case 'DELETE_ENTITY': {
        this.entities = this.entities.filter(e => e.id !== p.entity_id);
        this.relations = this.relations.filter(r =>
          r.sourceId !== p.entity_id && r.targetId !== p.entity_id
        );
        break;
      }

      case 'UPDATE_ENTITY': {
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? {
                ...e,
                name: p.entity_name || e.name,
                stereotype: p.stereotype !== undefined ? p.stereotype : e.stereotype,
                elementType: (p.element_type || p.elementType) !== undefined ? (p.element_type || p.elementType) : e.elementType,
                isAbstract: p.is_abstract !== undefined ? p.is_abstract : (p.isAbstract !== undefined ? p.isAbstract : e.isAbstract),
              }
            : e
        );
        break;
      }

      case 'MOVE_ENTITY': {
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? { ...e, position: p.position! }
            : e
        );
        break;
      }

      case 'ADD_COLUMN': {
        let newCol = { ...(p.column_changes as DBAttribute) };
        this.entities = this.entities.map(e => {
          if (e.id !== p.entity_id) return e;
          const names = new Set(e.attributes.map(a => a.name));
          let n = newCol.name;
          let c = 2;
          while (names.has(n)) { n = `${newCol.name}_${c++}`; }
          newCol = { ...newCol, name: n };
          return { ...e, attributes: [...e.attributes, newCol] };
        });
        break;
      }

      case 'UPDATE_COLUMN': {
        const oldName = p.column_name as string;
        const changes = p.column_changes as Partial<DBAttribute>;
        const newName = (changes as any).name as string | undefined;
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? {
                ...e,
                attributes: e.attributes.map(a =>
                  a.name === oldName ? { ...a, ...changes } : a
                ),
              }
            : e
        );
        if (newName && newName !== oldName) {
          this.relations = this.relations.map(r => {
            let nr = { ...r };
            if (r.sourceId === p.entity_id && r.sourceColumn === oldName) nr.sourceColumn = newName;
            if (r.targetId === p.entity_id && r.targetColumn === oldName) nr.targetColumn = newName;
            return nr;
          });
        }
        break;
      }

      case 'DELETE_COLUMN': {
        const delName = p.column_name as string;
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? { ...e, attributes: e.attributes.filter(a => a.name !== delName) }
            : e
        );
        this.relations = this.relations.filter(r =>
          !( (r.sourceId === p.entity_id && r.sourceColumn === delName) ||
             (r.targetId === p.entity_id && r.targetColumn === delName) )
        );
        break;
      }

      case 'RESIZE_ENTITY': {
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? {
                ...e,
                width: p.width !== undefined ? Number(p.width) : e.width,
                height: p.height !== undefined ? Number(p.height) : e.height,
              }
            : e
        );
        break;
      }

      case 'ASSIGN_CLASS_PACKAGE': {
        this.entities = this.entities.map(e =>
          e.id === p.entity_id
            ? { ...e, packageId: p.package_id }
            : e
        );
        break;
      }

      case 'CREATE_PACKAGE': {
        const pkgId = p.package_id || `pkg-${Date.now()}`;
        const pkgName = p.package_name || 'New Package';
        if (!this.packages.some(pkg => pkg.id === pkgId)) {
          this.packages.push({ id: pkgId, name: pkgName });
        }
        break;
      }

      case 'UPDATE_PACKAGE': {
        this.packages = this.packages.map(pkg =>
          pkg.id === p.package_id
            ? { ...pkg, name: p.package_name || pkg.name }
            : pkg
        );
        break;
      }

      case 'DELETE_PACKAGE': {
        this.packages = this.packages.filter(pkg => pkg.id !== p.package_id);
        this.entities = this.entities.map(e =>
          e.packageId === p.package_id ? { ...e, packageId: undefined } : e
        );
        break;
      }

      case 'CREATE_RELATION': {
        this.relations.push({
          id: p.relation_id || `rel-${Date.now()}`,
          sourceId: p.source_entity_id!,
          targetId: p.target_entity_id!,
          type: p.relation_type || '1:N',
          name: p.name ?? null,
          sourceRole: p.source_role ?? null,
          targetRole: p.target_role ?? null,
          sourceMultiplicity: p.source_multiplicity ?? null,
          targetMultiplicity: p.target_multiplicity ?? null,
          sourceColumn: p.source_column || '',
          targetColumn: p.target_column || '',
        });
        break;
      }

      case 'DELETE_RELATION': {
        this.relations = this.relations.filter(r => r.id !== p.relation_id);
        break;
      }

      case 'LINK_ASSOCIATION_CLASS': {
        this.relations = this.relations.map(r =>
          r.id === (p.relation_id || p.association_id)
            ? { ...r, associationClassId: p.class_id || p.entity_id }
            : r
        );
        break;
      }

      case 'UNLINK_ASSOCIATION_CLASS': {
        this.relations = this.relations.map(r =>
          r.id === (p.relation_id || p.association_id)
            ? { ...r, associationClassId: null }
            : r
        );
        break;
      }
    }

    this.version = cmd.model_version;
  }
}

test('DiagramDomain: CREATE_CLASS creates entity and updates model version', () => {
  const engine = new DiagramDomainEngine();
  engine.applyCommand({
    command_id: 'cmd-1',
    command_type: 'CREATE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 1,
    payload: {
      class_id: 'c-1',
      class_name: 'Usuario',
      attributes: [{ name: 'id', type: 'UUID', isPk: true }],
      position: { x: 120, y: 220 },
    },
  });

  assert.equal(engine.entities.length, 1);
  assert.equal(engine.entities[0].id, 'c-1');
  assert.equal(engine.entities[0].name, 'Usuario');
  assert.equal(engine.entities[0].attributes.length, 1);
  assert.equal(engine.version, 1);
});

test('DiagramDomain: MOVE_CLASS updates entity position', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [{ id: 'c-1', name: 'Order', attributes: [], position: { x: 10, y: 10 } }];
  engine.applyCommand({
    command_id: 'cmd-2',
    command_type: 'MOVE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 2,
    payload: {
      class_id: 'c-1',
      position: { x: 300, y: 450 },
    },
  });

  assert.equal(engine.entities[0].position.x, 300);
  assert.equal(engine.entities[0].position.y, 450);
  assert.equal(engine.version, 2);
});

test('DiagramDomain: ADD_ATTRIBUTE avoids duplicate names by suffixing', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [{
    id: 'c-1',
    name: 'Order',
    attributes: [{ name: 'total', type: 'Float' }],
    position: { x: 0, y: 0 },
  }];

  engine.applyCommand({
    command_id: 'cmd-3',
    command_type: 'ADD_ATTRIBUTE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 3,
    payload: {
      class_id: 'c-1',
      attribute_changes: { name: 'total', type: 'Decimal' },
    },
  });

  assert.equal(engine.entities[0].attributes.length, 2);
  assert.equal(engine.entities[0].attributes[0].name, 'total');
  assert.equal(engine.entities[0].attributes[1].name, 'total_2');
});

test('DiagramDomain: UPDATE_ATTRIBUTE renames column and propagates to relations', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [{
    id: 'c-1',
    name: 'Customer',
    attributes: [{ name: 'customer_code', type: 'String' }],
    position: { x: 0, y: 0 },
  }];
  engine.relations = [{
    id: 'r-1',
    sourceId: 'c-1',
    targetId: 'c-2',
    type: '1:N',
    sourceColumn: 'customer_code',
  }];

  engine.applyCommand({
    command_id: 'cmd-4',
    command_type: 'UPDATE_ATTRIBUTE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 4,
    payload: {
      class_id: 'c-1',
      attribute_name: 'customer_code',
      attribute_changes: { name: 'client_id' },
    },
  });

  assert.equal(engine.entities[0].attributes[0].name, 'client_id');
  assert.equal(engine.relations[0].sourceColumn, 'client_id');
});

test('DiagramDomain: DELETE_ENTITY cascades and deletes all connected relations', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [
    { id: 'c-1', name: 'User', attributes: [], position: { x: 0, y: 0 } },
    { id: 'c-2', name: 'Post', attributes: [], position: { x: 100, y: 100 } },
  ];
  engine.relations = [
    { id: 'r-1', sourceId: 'c-1', targetId: 'c-2', type: '1:N' },
    { id: 'r-2', sourceId: 'c-2', targetId: 'c-3', type: '1:N' },
  ];

  engine.applyCommand({
    command_id: 'cmd-5',
    command_type: 'DELETE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 5,
    payload: { class_id: 'c-1' },
  });

  assert.equal(engine.entities.length, 1);
  assert.equal(engine.entities[0].id, 'c-2');
  assert.equal(engine.relations.length, 1);
  assert.equal(engine.relations[0].id, 'r-2');
});

test('DiagramDomain: LINK and UNLINK association class modifies relation pointer', () => {
  const engine = new DiagramDomainEngine();
  engine.relations = [{
    id: 'r-1',
    sourceId: 'c-1',
    targetId: 'c-2',
    type: 'N:M',
  }];

  engine.applyCommand({
    command_id: 'cmd-6',
    command_type: 'LINK_ASSOCIATION_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 6,
    payload: { association_id: 'r-1', class_id: 'c-assoc' },
  });
  assert.equal(engine.relations[0].associationClassId, 'c-assoc');

  engine.applyCommand({
    command_id: 'cmd-7',
    command_type: 'UNLINK_ASSOCIATION_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 7,
    payload: { association_id: 'r-1' },
  });
  assert.equal(engine.relations[0].associationClassId, null);
});

test('DiagramDomain: RESIZE_ENTITY and RESIZE_CLASS adjust node dimensions', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [
    { id: 'c-1', name: 'Order', attributes: [], position: { x: 0, y: 0 } },
  ];

  engine.applyCommand({
    command_id: 'cmd-resize-1',
    command_type: 'RESIZE_ENTITY',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 8,
    payload: { entity_id: 'c-1', width: 260, height: 180 },
  });
  assert.equal(engine.entities[0].width, 260);
  assert.equal(engine.entities[0].height, 180);

  engine.applyCommand({
    command_id: 'cmd-resize-2',
    command_type: 'RESIZE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 9,
    payload: { class_id: 'c-1', width: 320, height: 240 },
  });
  assert.equal(engine.entities[0].width, 320);
  assert.equal(engine.entities[0].height, 240);
});

test('DiagramDomain: Package lifecycle and ASSIGN_CLASS_PACKAGE', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [
    { id: 'c-1', name: 'User', attributes: [], position: { x: 0, y: 0 } },
  ];

  // Create Package
  engine.applyCommand({
    command_id: 'cmd-pkg-1',
    command_type: 'CREATE_PACKAGE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 10,
    payload: { package_id: 'pkg-auth', package_name: 'Authentication' },
  });
  assert.equal(engine.packages.length, 1);
  assert.equal(engine.packages[0].name, 'Authentication');

  // Assign Class to Package
  engine.applyCommand({
    command_id: 'cmd-pkg-2',
    command_type: 'ASSIGN_CLASS_PACKAGE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 11,
    payload: { entity_id: 'c-1', package_id: 'pkg-auth' },
  });
  assert.equal(engine.entities[0].packageId, 'pkg-auth');

  // Update Package
  engine.applyCommand({
    command_id: 'cmd-pkg-3',
    command_type: 'UPDATE_PACKAGE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 12,
    payload: { package_id: 'pkg-auth', package_name: 'Auth Module' },
  });
  assert.equal(engine.packages[0].name, 'Auth Module');

  // Delete Package
  engine.applyCommand({
    command_id: 'cmd-pkg-4',
    command_type: 'DELETE_PACKAGE',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 13,
    payload: { package_id: 'pkg-auth' },
  });
  assert.equal(engine.packages.length, 0);
  assert.equal(engine.entities[0].packageId, undefined);
});

test('DiagramDomain: Association roles and multiplicities', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [
    { id: 'c-1', name: 'Order', attributes: [], position: { x: 0, y: 0 } },
    { id: 'c-2', name: 'Customer', attributes: [], position: { x: 100, y: 0 } },
  ];

  engine.applyCommand({
    command_id: 'cmd-rel-1',
    command_type: 'CREATE_RELATION',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 14,
    payload: {
      relation_id: 'r-1',
      source_entity_id: 'c-1',
      target_entity_id: 'c-2',
      relation_type: 'association',
      name: 'places',
      source_role: 'placedOrders',
      target_role: 'buyer',
      source_multiplicity: '0..*',
      target_multiplicity: '1',
    },
  });

  assert.equal(engine.relations.length, 1);
  const rel = engine.relations[0];
  assert.equal(rel.name, 'places');
  assert.equal(rel.sourceRole, 'placedOrders');
  assert.equal(rel.targetRole, 'buyer');
  assert.equal(rel.sourceMultiplicity, '0..*');
  assert.equal(rel.targetMultiplicity, '1');
});

test('DiagramDomain: DELETE_ENTITY undo restores entity and cascaded relations with roles and multiplicities', () => {
  const engine = new DiagramDomainEngine();
  engine.entities = [
    { id: 'c-user', name: 'User', attributes: [{ name: 'id', type: 'UUID', isPk: true }], position: { x: 50, y: 50 } },
    { id: 'c-order', name: 'Order', attributes: [{ name: 'id', type: 'UUID', isPk: true }], position: { x: 250, y: 50 } },
  ];
  engine.relations = [
    {
      id: 'rel-user-order',
      sourceId: 'c-user',
      targetId: 'c-order',
      type: '1:N',
      name: 'user_orders',
      sourceRole: 'owner',
      targetRole: 'purchases',
      sourceMultiplicity: '1',
      targetMultiplicity: '0..*',
    },
  ];

  // Capture pre-snapshot
  const snapshot = {
    entities: JSON.parse(JSON.stringify(engine.entities)),
    relations: JSON.parse(JSON.stringify(engine.relations)),
  };

  // User deletes entity 'c-user'
  engine.applyCommand({
    command_id: 'cmd-del-1',
    command_type: 'DELETE_ENTITY',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 20,
    payload: { entity_id: 'c-user' },
  });

  // Entity and connected relation must be deleted
  assert.equal(engine.entities.length, 1);
  assert.equal(engine.entities[0].id, 'c-order');
  assert.equal(engine.relations.length, 0);

  // Invert DELETE_ENTITY using pre-snapshot
  const deletedEntity = snapshot.entities.find((e: any) => e.id === 'c-user');
  assert.ok(deletedEntity);

  // Inverse creates entity back
  engine.applyCommand({
    command_id: 'cmd-undo-entity',
    command_type: 'CREATE_ENTITY',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 21,
    payload: {
      entity_id: deletedEntity.id,
      entity_name: deletedEntity.name,
      columns: deletedEntity.attributes,
      position: deletedEntity.position,
    },
  });

  // Inverse restores cascaded relations
  const relsToRestore = snapshot.relations.filter(
    (r: any) => r.sourceId === 'c-user' || r.targetId === 'c-user'
  );
  for (const r of relsToRestore) {
    engine.applyCommand({
      command_id: 'cmd-undo-rel',
      command_type: 'CREATE_RELATION',
      board_id: 'b-1',
      user_id: 'u-1',
      model_version: 22,
      payload: {
        relation_id: r.id,
        source_entity_id: r.sourceId,
        target_entity_id: r.targetId,
        relation_type: r.type,
        name: r.name,
        source_role: r.sourceRole,
        target_role: r.targetRole,
        source_multiplicity: r.sourceMultiplicity,
        target_multiplicity: r.targetMultiplicity,
      },
    });
  }

  // Verification: Both entity and relation are fully restored
  assert.equal(engine.entities.length, 2);
  assert.equal(engine.relations.length, 1);
  const restoredRel = engine.relations[0];
  assert.equal(restoredRel.id, 'rel-user-order');
  assert.equal(restoredRel.name, 'user_orders');
  assert.equal(restoredRel.sourceRole, 'owner');
  assert.equal(restoredRel.targetRole, 'purchases');
  assert.equal(restoredRel.sourceMultiplicity, '1');
  assert.equal(restoredRel.targetMultiplicity, '0..*');
});
