import React, { lazy, useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Method, API } from "./config/Init.js";

const Home = lazy(() => import("./Components/Home"));
const Service = lazy(() => import("./Components/Service"));
const ViewMenu = lazy(() => import("./Components/ViewMenu"));
const AboutUs = lazy(() => import("./Components/Aboutus"));
const ContectUs = lazy(() => import("./Components/ContectUs"));
const Login = lazy(() => import("./Components/Login"));
const VerifyOTP = lazy(() => import("./Components/VerifyOTP"));
const ResetPassword = lazy(() => import("./Components/ResetPassword"));
const Register = lazy(() => import("./Components/Register"));
const UserProfile = lazy(() => import("./Components/UserProfile"));
const LogOut = lazy(() => import("./Components/LogOut"));
const DineinSelectTable = lazy(() => import("./Components/DineinSelectTable"));
const UserOrderMenu = lazy(() => import("./Components/UserOrderMenu"));
const ViewCart = lazy(() => import("./Components/ViewCart"));
const OrderHistory = lazy(() => import("./Components/OrderHistory"));
const DineInBilling = lazy(() => import("./Components/DineInBilling"));
const TakeAwayOrderMenu = lazy(() => import("./Components/TakeAwayOrderMenu"));
const TakeAwayViewCart = lazy(() => import("./Components/TakeAwayViewCart"));
const TakeAwayOrderHistory = lazy(() => import("./Components/TakeAwayOrderHistory"));
const TakeAwayBilling = lazy(() => import("./Components/TakeAwayBilling"));
const Thakyou = lazy(() => import("./Components/Thakyou"));
const OrderDetails = lazy(() => import("./Components/OrderDetails"));
const Delevery = lazy(() => import("./Components/Delevery"));
const Reservation = lazy(() => import("./Components/Reservation"));
const NotFoundPage = lazy(() => import("./Components/NotFoundPage"));

const buildRequestedPath = (location) =>
        `${location.pathname || "/"}${location.search || ""}${location.hash || ""}`;

function LoginRedirect() {
        const location = useLocation();

        useEffect(() => {
                Method.rememberRedirectAfterLogin(buildRequestedPath(location));
        }, [location]);

        return <Navigate to="/login" replace />;
}

function GuestOnlyRoute() {
        const isLoggedIn = Method.checkLoginStatus().status === 200;
        return isLoggedIn ? <Navigate to={Method.getRedirectAfterLogin("/home")} replace /> : <Outlet />;
}

function CustomerProtectedRoute() {
        const isLoggedIn = Method.checkLoginStatus().status === 200;
        return isLoggedIn ? <Outlet /> : <LoginRedirect />;
}

function TableProtectedRoute() {
        const navigate = useNavigate();
        const customerdata = Method.checkLoginStatus();
        const [tableState, setTableState] = useState({
                checking: true,
                isValid: false,
                tableFreed: false
        });

        useEffect(() => {
                let isMounted = true;
                const verifySession = async () => {
                        if (customerdata.status !== 200) return;

                        try {
                                const session = await API.CheckCustomerTableSession(customerdata.data._id);
                                if (!isMounted) return;

                                if (session?.pendingPayment && session?.order) {
                                        navigate(`/dine-in/billing/${session.order._id}?type=0`, { replace: true });
                                        return;
                                }

                                if (session?.hasActiveTable && session?.table) {
                                        Method.setCookie("selectedTable", {
                                                id: session.table._id,
                                                table_no: session.table.number,
                                                redirecturl: session.table.url || ""
                                        });
                                        setTableState({
                                                checking: false,
                                                isValid: true,
                                                tableFreed: false
                                        });
                                } else {
                                        // Customer has no active table on server (table was freed or not selected yet)
                                        const hadLocalCookie = Method.checkSelectedTable().status === 200;
                                        Method.deleteCookie("selectedTable");
                                        Method.deleteCookie("addtocart");

                                        if (hadLocalCookie) {
                                                setTableState({
                                                        checking: false,
                                                        isValid: false,
                                                        tableFreed: true
                                                });
                                        } else {
                                                setTableState({
                                                        checking: false,
                                                        isValid: false,
                                                        tableFreed: false
                                                });
                                        }
                                }
                        } catch (err) {
                                if (!isMounted) return;
                                setTableState({
                                        checking: false,
                                        isValid: Method.checkSelectedTable().status === 200,
                                        tableFreed: false
                                });
                        }
                };

                verifySession();

                // Periodic check every 7 seconds to detect if admin frees table in real time
                const interval = setInterval(verifySession, 7000);

                return () => {
                        isMounted = false;
                        clearInterval(interval);
                };
        }, [customerdata.status, customerdata.data?._id, navigate]);

        if (customerdata.status !== 200) return <LoginRedirect />;

        if (tableState.checking) {
                return (
                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#121218', color: '#fff' }}>
                                {Method.showLoader()}
                        </div>
                );
        }

        if (tableState.tableFreed) {
                return (
                        <div className="modal-overlay user-not-select" style={{ zIndex: 9999999999 }}>
                                <div className="modal-content-select alert-modal width-40" style={{ textAlign: 'center', margin: 'auto' }}>
                                        <span className="material-symbols-outlined modal-icon required fs-50">table_restaurant</span>
                                        <h3 className="modal-title fs-25 required">Table Released</h3>
                                        <p className="modal-description fs-20" style={{ color: '#ffffffcc', margin: '15px 0' }}>
                                                Your table has been freed by the cafe management. You have been removed from this table.
                                        </p>
                                        <p className="note fs-18" style={{ color: 'var(--theme-color)', marginBottom: '25px' }}>
                                                Please return to the home page or select a table again to continue dining.
                                        </p>
                                        <div style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
                                                <button
                                                        className="main-btn plr-40"
                                                        onClick={() => {
                                                                Method.deleteCookie("selectedTable");
                                                                Method.deleteCookie("addtocart");
                                                                window.location.href = '/';
                                                        }}
                                                >
                                                        Go to Home
                                                </button>
                                        </div>
                                </div>
                        </div>
                );
        }

        return tableState.isValid ? <Outlet /> : <Navigate to="/dine-in/select-table" replace />;
}

const AppRoutes = () => {
        return (
                <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/home" element={<Home />} />
                        <Route path="/services" element={<Service />} />
                        <Route path="/aboutus" element={<AboutUs />} />
                        <Route path="/contactus" element={<ContectUs />} />
                        <Route path="/view-menu" element={<ViewMenu />} />
                        <Route path="/verify/otp" element={<VerifyOTP />} />
                        <Route path="/reset/password" element={<ResetPassword />} />
                        <Route path="/delevery" element={<Delevery />} />
                        <Route path="/reservation" element={<Reservation />} />

                        <Route element={<GuestOnlyRoute />}>
                                <Route path="/login" element={<Login />} />
                                <Route path="/register" element={<Register />} />
                        </Route>

                        <Route element={<CustomerProtectedRoute />}>
                                <Route path="/user/profile/:_id" element={<UserProfile />} />
                                <Route path="/user/logout/:_id" element={<LogOut />} />
                                <Route path="/dine-in/select-table" element={<DineinSelectTable />} />
                                <Route path="/take-away/menu/:randomString" element={<TakeAwayOrderMenu />} />
                                <Route path="/take-away/view-cart/:randomString" element={<TakeAwayViewCart />} />
                                <Route path="/take-away/order/summery/:randomString" element={<TakeAwayOrderHistory />} />
                                <Route path="/take-away/order/history/:randomString" element={<TakeAwayOrderHistory />} />
                                <Route path="/take-away/billing/:orderid" element={<TakeAwayBilling />} />
                                <Route path="/dine-in/billing/:orderid" element={<DineInBilling />} />
                                <Route path="/orderdetails/:orderid" element={<OrderDetails />} />
                                <Route path="/thank_you/:orderid" element={<Thakyou />} />
                        </Route>

                        <Route element={<TableProtectedRoute />}>
                                <Route path="/dine-in/menu/:tableno" element={<UserOrderMenu />} />
                                <Route path="/view-cart/:tableno" element={<ViewCart />} />
                                <Route path="/order/summery/:tableno" element={<OrderHistory />} />
                                <Route path="/order/history/:tableno" element={<OrderHistory />} />
                        </Route>

                        <Route path="*" element={<NotFoundPage />} />
                </Routes>
        );
};

export default AppRoutes;
