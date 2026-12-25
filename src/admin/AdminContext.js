import { createContext, useContext } from "react";

// The signed-in staff member: { id, name, username, email, role }.
export const AdminUserContext = createContext(null);

export function useAdminUser() {
  return useContext(AdminUserContext);
}
