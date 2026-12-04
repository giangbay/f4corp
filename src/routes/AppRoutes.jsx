import { Navigate, Route, Routes } from "react-router-dom";
import AdminAccountsPage from "../pages/admin/AdminAccountsPage.jsx";
import AdminAnalyticsPage from "../pages/admin/AdminAnalyticsPage.jsx";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage.jsx";
import AdminHealthPage from "../pages/admin/AdminHealthPage.jsx";
import AdminMenuSection from "../pages/admin/AdminMenuSection.jsx";
import AdminPage from "../pages/admin/AdminPage.jsx";
import AdminRevenuePage from "../pages/admin/AdminRevenuePage.jsx";
import AdminSeoPage from "../pages/admin/AdminSeoPage.jsx";
import AdminStaffPage from "../pages/admin/AdminStaffPage.jsx";

import OrderManagementSection from "../pages/admin/OrderManagementSection.jsx";
import LoginPage from "../pages/auth/LoginPage.jsx";

import StaffPayrollPage from "../pages/staff/StaffPayrollPage.jsx";
import StaffSchedulePage from "../pages/staff/StaffSchedulePage.jsx";

import ChatPage from "../pages/ChatPage.jsx";

import OrdersPage from "../pages/OrdersPage.jsx";

import { ResetPasswordPage } from "../components/auth/ResetPassword.jsx";
import BlogPage from "../pages/site/BlogPage.jsx";
import HomePage from "../pages/site/HomePage.jsx";
import MenuItemPage from "../pages/site/MenuItemPage.jsx";
import MenuPage from "../pages/site/MenuPage.jsx";
import NotFoundPage from "../pages/site/NotFoundPage.jsx";
import ShopPage from "../pages/site/ShopPage.jsx";
import ShopPoliciesPage from "../pages/site/ShopPoliciesPage.jsx";
import SpacePage from "../pages/site/SpacePage.jsx";
import StoryPage from "../pages/site/StoryPage.jsx";
import VisitPage from "../pages/site/VisitPage.jsx";

function AdminMenuPage() {
  return <AdminMenuSection />;
}

function AdminOrdersPage() {
  return <OrderManagementSection />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/story" element={<StoryPage />} />
      <Route path="/space" element={<SpacePage />} />
      <Route path="/menu/:slug" element={<MenuItemPage />} />
      <Route path="/menu" element={<MenuPage />} />
      <Route path="/shop/:slug" element={<MenuItemPage />} />
      <Route path="/shop" element={<ShopPage />} />
      <Route path="/chinh-sach" element={<ShopPoliciesPage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:blogId" element={<BlogPage />} />
      <Route path="/visit" element={<VisitPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/chat" element={<ChatPage />} />
      <Route path="/shifts" element={<StaffSchedulePage />} />
      <Route path="/admin" element={<AdminPage />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="menu" element={<AdminMenuPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="revenue" element={<AdminRevenuePage />} />
        <Route path="health" element={<AdminHealthPage />} />
        <Route path="seo" element={<AdminSeoPage />} />
        <Route path="analytics" element={<AdminAnalyticsPage />} />
        <Route path="payroll" element={<Navigate to="/shifts#bang-cong" replace />} />
        <Route path="staff" element={<AdminStaffPage />} />
        <Route path="accounts" element={<AdminAccountsPage />} />
      </Route>
      <Route path="/orders" element={<OrdersPage />} />
      <Route path="/payroll" element={<StaffPayrollPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}