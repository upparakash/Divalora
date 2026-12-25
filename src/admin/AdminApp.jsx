import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AdminLayout from "./AdminLayout.jsx";
import AdminLoginPage from "./AdminLoginPage.jsx";
import AdminProductList from "./AdminProductList.jsx";
import AdminProductForm from "./AdminProductForm.jsx";
import AdminBannerList from "./AdminBannerList.jsx";
import AdminBannerForm from "./AdminBannerForm.jsx";
import CrmDashboard from "./crm/CrmDashboard.jsx";
import ContactList from "./crm/ContactList.jsx";
import ContactDetail from "./crm/ContactDetail.jsx";
import Pipeline from "./crm/Pipeline.jsx";
import TaskList from "./crm/TaskList.jsx";
import StaffList from "./crm/StaffList.jsx";
import AccountPage from "./crm/AccountPage.jsx";
import TemplatesPage from "./crm/TemplatesPage.jsx";
import DuplicatesPage from "./crm/DuplicatesPage.jsx";
import StoreSettingsPage from "./crm/StoreSettingsPage.jsx";
import MarketsPage from "./MarketsPage.jsx";
import WebsiteHome from "./website/WebsiteHome.jsx";
import PageEditor from "./website/PageEditor.jsx";
import ShopPageEditor from "./website/ShopPageEditor.jsx";
import AnnouncementEditor from "./website/AnnouncementEditor.jsx";
import FaqEditor from "./website/FaqEditor.jsx";
import MediaLibrary from "./website/MediaLibrary.jsx";
import OrderList from "./orders/OrderList.jsx";
import OrderDetail from "./orders/OrderDetail.jsx";
import ReturnsPage from "./orders/ReturnsPage.jsx";
import OffersPage from "./engagement/OffersPage.jsx";
import ReviewsPage from "./engagement/ReviewsPage.jsx";
import ExperiencePage from "./engagement/ExperiencePage.jsx";
import MapPage from "./engagement/MapPage.jsx";
import { AdminUserContext } from "./AdminContext.js";
import { canManageCatalog } from "./crm/shared.js";
import { me, logout } from "../lib/adminApi.js";

export default function AdminApp() {
  const [session, setSession] = useState({ status: "loading", user: null });

  useEffect(() => {
    me()
      .then((user) => setSession({ status: "authed", user }))
      .catch(() => setSession({ status: "anon", user: null }));
  }, []);

  async function handleLogout() {
    await logout().catch(() => {});
    setSession({ status: "anon", user: null });
  }

  if (session.status === "loading") {
    return (
      <div className="admin">
        <p className="admin-state">Loading…</p>
      </div>
    );
  }

  if (session.status === "anon") {
    return <AdminLoginPage onSuccess={(user) => setSession({ status: "authed", user })} />;
  }

  const { user } = session;
  const catalog = canManageCatalog(user);

  return (
    <AdminUserContext.Provider value={user}>
      <AdminLayout user={user} onLogout={handleLogout}>
        <Routes>
          <Route path="/" element={<CrmDashboard />} />
          <Route path="/contacts" element={<ContactList />} />
          <Route path="/contacts/:id" element={<ContactDetail />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/tasks" element={<TaskList />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/orders" element={<OrderList />} />
          <Route path="/orders/:number" element={<OrderDetail />} />
          <Route path="/returns" element={<ReturnsPage />} />
          <Route path="/map" element={<MapPage />} />
          {user.role === "owner" && <Route path="/team" element={<StaffList />} />}
          {catalog && (
            <>
              <Route path="/contacts/duplicates" element={<DuplicatesPage />} />
              <Route path="/templates" element={<TemplatesPage />} />
              <Route path="/settings" element={<StoreSettingsPage />} />
              <Route path="/markets" element={<MarketsPage />} />
              <Route path="/website" element={<WebsiteHome />} />
              <Route path="/website/home" element={<PageEditor key="home" page="home" />} />
              <Route path="/website/about" element={<PageEditor key="about" page="about" />} />
              <Route path="/website/shop" element={<ShopPageEditor />} />
              <Route path="/website/announcement" element={<AnnouncementEditor />} />
              <Route path="/website/faq" element={<FaqEditor />} />
              <Route path="/website/images" element={<MediaLibrary />} />
              <Route path="/website/experience" element={<ExperiencePage />} />
              <Route path="/offers" element={<OffersPage />} />
              <Route path="/reviews" element={<ReviewsPage />} />
              <Route path="/products" element={<AdminProductList />} />
              <Route path="/products/new" element={<AdminProductForm mode="create" />} />
              <Route path="/products/:id/edit" element={<AdminProductForm mode="edit" />} />
              <Route path="/banners" element={<AdminBannerList />} />
              <Route path="/banners/new" element={<AdminBannerForm mode="create" />} />
              <Route path="/banners/:id/edit" element={<AdminBannerForm mode="edit" />} />
            </>
          )}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </AdminLayout>
    </AdminUserContext.Provider>
  );
}
