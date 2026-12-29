import { Outlet } from "react-router";
export default function AuthLayout() {
  return (
    <div className="wrap auth">
      <Outlet />
    </div>
  );
}
