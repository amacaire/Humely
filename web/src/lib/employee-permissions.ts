/**
 * What the current member may do on the Employees pages — each flag is the exact permission the matching API route
 * requires (api/src/employees/employees.controller.ts, api/src/groups/groups.controller.ts), never the base role, so a custom
 * role or an adjusted member sees exactly the buttons that will work. Hiding is a convenience: the API re-checks every call.
 */
export type EmployeeAbilities = {
  create: boolean; // add one person, import a CSV
  edit: boolean; // names, status, groups (one person or in bulk)
  remove: boolean; // delete, and GDPR erasure (both behind employees.delete)
  export: boolean; // CSV export of the list, GDPR export of one person
  viewGroups: boolean;
  createGroup: boolean;
};

export function employeeAbilities(can: (permission: string) => boolean): EmployeeAbilities {
  return {
    create: can('employees.create'),
    edit: can('employees.edit'),
    remove: can('employees.delete'),
    export: can('employees.export'),
    viewGroups: can('groups.view'),
    createGroup: can('groups.create'),
  };
}

/** Whether selecting rows leads anywhere: at least one bulk action is allowed. */
export const canActOnSelection = (a: EmployeeAbilities) => a.edit || a.remove || a.export || a.createGroup;
