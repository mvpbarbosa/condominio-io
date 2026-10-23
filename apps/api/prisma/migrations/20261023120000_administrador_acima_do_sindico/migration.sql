-- ADR-0030: o administrador do cliente passa a ter todas as permissões do condomínio, e o síndico
-- deixa de decidir papéis. Só os papéis padrão mudam; papel criado pelo condomínio fica como está.

-- O administrador padrão de cada condomínio recebe o que faltava.
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."condominium_id" IS NOT NULL
  AND r."is_system_default"
  AND r."name" = 'administrador'
  AND p."key" NOT LIKE 'platform.%'
ON CONFLICT DO NOTHING;

-- O síndico padrão perde role.manage só onde já há administrador ativo com usuário ativo: sem ele, o
-- condomínio ficaria sem ninguém para gerir papéis (RN-065). Onde não há, o síndico continua com
-- role.manage até a plataforma convidar o administrador.
DELETE FROM "role_permissions" rp
USING "roles" r, "permissions" p
WHERE rp."role_id" = r."id"
  AND rp."permission_id" = p."id"
  AND r."condominium_id" IS NOT NULL
  AND r."is_system_default"
  AND r."name" = 'sindico'
  AND p."key" = 'role.manage'
  AND EXISTS (
    SELECT 1
    FROM "membership_roles" mr
    JOIN "condominium_memberships" m ON m."id" = mr."membership_id"
    JOIN "users" u ON u."id" = m."user_id"
    JOIN "roles" admin ON admin."id" = mr."role_id"
    WHERE admin."condominium_id" = r."condominium_id"
      AND admin."is_system_default"
      AND admin."name" = 'administrador'
      AND m."status" = 'ACTIVE'
      AND u."status" = 'ACTIVE'
  );
