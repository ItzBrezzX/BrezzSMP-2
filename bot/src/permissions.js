export function isStaff(interaction, config) {
  if (config.staffUserIds.has(interaction.user.id)) return true;
  const roles = interaction.member?.roles;
  if (roles?.cache?.has) return roles.cache.has(config.staffRoleId);
  if (Array.isArray(roles)) return roles.includes(config.staffRoleId);
  return Boolean(roles?.includes?.(config.staffRoleId));
}
