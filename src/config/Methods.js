import "./Methods.css";
import AOS from "aos";
import "aos/dist/aos.css";
import ConfigClass from "./Config.js";
import React, { useState, useEffect, useRef, useCallback } from "react";

const BillViewerModal = ({ billUrl, onClose }) => {
        const [htmlContent, setHtmlContent] = useState('');
        const [loading, setLoading] = useState(true);
        const [isAnimatingOut, setIsAnimatingOut] = useState(false);

    useEffect(() => {
        if (billUrl) {
            setLoading(true);
            fetch(billUrl)
                .then(response => response.text())
                .then(html => {
                    // Replace 'body {' with '.bill-container {' to prevent global style override
                    const safeHtml = html.replace(/body\s*\{/gi, '.bill-container {');
                    setHtmlContent(safeHtml);
                    setLoading(false);
                })
                .catch(err => {
                    console.error("Failed to load bill HTML", err);
                    setHtmlContent(`<div style="padding: 40px; color: red; text-align: center;">Error loading bill: ${err.message}. Please use the Download button.</div>`);
                    setLoading(false);
                });
        }
    }, [billUrl]);

        const handlePrint = () => {
                const printWindow = window.open('', '_blank');
                printWindow.document.write(htmlContent);
                printWindow.document.close();
                printWindow.focus();
                setTimeout(() => {
                        printWindow.print();
                        printWindow.close();
                }, 500);
        };

        const handleClose = () => {
                setIsAnimatingOut(true);
                setTimeout(() => onClose(), 300);
        };

        if (!billUrl) return null;

        return (
                <div className="modal-overlay user-not-select" style={{ zIndex: 99999999999999 }}>
                        <div className={`modal-content-select order-modal width-60 ${isAnimatingOut ? "fade-out" : ""}`} style={{ height: '90vh', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
                                <button className="sidebar-close-btn" onClick={handleClose}>
                                        <span className="material-symbols-outlined fs-20">close</span>
                                </button>

                                <h3 className="modal-title mt-30 m-0" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                                        <span>Bill Viewer</span>
                                        <button className="main-btn" onClick={handlePrint} disabled={loading || !htmlContent} style={{ marginRight: 50 }}>
                                                <i className="fa-solid fa-print"></i> Print / Download PDF
                                        </button>
                                </h3>

                <div className="card-ui" style={{ flex: 1, backgroundColor: '#fff', borderRadius: 8, padding: 0, overflow: 'auto', color: '#000' }}>
                    {loading ? (
                        <div style={{ padding: 40, textAlign: 'center', color: '#666' }}>Loading Bill...</div>
                    ) : htmlContent ? (
                        <div className="bill-container" dangerouslySetInnerHTML={{ __html: htmlContent }} />
                    ) : (
                        <div style={{ padding: 40, textAlign: 'center', color: '#ff4d4d' }}>Invalid Bill URL or Bill Not Found</div>
                    )}
                </div>
                        </div>
                </div>
        );
};

const Config = new ConfigClass();
const cafeurl = Config.moonlightcafelogo;

/* ==========================================================
   MACOS-STYLE SWIPEABLE TOAST NOTIFICATION COMPONENT
========================================================== */
function ToastNotification({ popup, onClose }) {
	const [dragX, setDragX] = useState(0);
	const [isDragging, setIsDragging] = useState(false);
	const [isPaused, setIsPaused] = useState(false);
	const [isDismissing, setIsDismissing] = useState(false);

	const duration = popup.duration || 5000;
	const remainingTimeRef = useRef(duration);
	const timerRef = useRef(null);
	const startTimeRef = useRef(Date.now());
	const isHoveredRef = useRef(false);
	const isDraggingRef = useRef(false);
	const isDismissingRef = useRef(false);
	const dragStartXRef = useRef(0);
	const dragStartTimeRef = useRef(0);

	const startTimer = useCallback((ms) => {
		if (timerRef.current) clearTimeout(timerRef.current);
		startTimeRef.current = Date.now();
		timerRef.current = setTimeout(() => {
			dismissToast();
		}, ms);
	}, []);

	const dismissToast = useCallback(() => {
		if (isDismissingRef.current) return;
		isDismissingRef.current = true;
		setIsDismissing(true);
		if (timerRef.current) clearTimeout(timerRef.current);
		setTimeout(() => {
			onClose?.();
		}, 240);
	}, [onClose]);

	// Initialize countdown timer
	useEffect(() => {
		remainingTimeRef.current = duration;
		startTimeRef.current = Date.now();
		isDismissingRef.current = false;
		setIsDismissing(false);
		setIsPaused(false);
		setDragX(0);
		startTimer(duration);

		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [popup.key, duration, startTimer]);

	// Hover handlers (Pause timer on hover, resume on leave)
	const handleMouseEnter = () => {
		isHoveredRef.current = true;
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		const elapsed = Date.now() - startTimeRef.current;
		remainingTimeRef.current = Math.max(100, remainingTimeRef.current - elapsed);
		setIsPaused(true);
	};

	const handleMouseLeave = () => {
		isHoveredRef.current = false;
		if (!isDraggingRef.current && !isDismissingRef.current) {
			setIsPaused(false);
			startTimeRef.current = Date.now();
			startTimer(remainingTimeRef.current);
		}
	};

	// Catch and slide right to remove handler
	const handlePointerDown = (e) => {
		if (e.button !== 0 && e.pointerType === "mouse") return;
		e.preventDefault();

		isDraggingRef.current = true;
		setIsDragging(true);
		dragStartXRef.current = e.clientX;
		dragStartTimeRef.current = Date.now();

		// Pause timer immediately when caught
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		const elapsed = Date.now() - startTimeRef.current;
		remainingTimeRef.current = Math.max(100, remainingTimeRef.current - elapsed);
		setIsPaused(true);

		const onPointerMove = (moveEv) => {
			if (!isDraggingRef.current || isDismissingRef.current) return;
			const deltaX = moveEv.clientX - dragStartXRef.current;
			if (deltaX < 0) {
				// Rubberband resistance when pulling left
				setDragX(Math.max(-20, deltaX * 0.15));
			} else {
				// 1:1 direct tracking when sliding right
				setDragX(deltaX);
			}
		};

		const onPointerUp = (upEv) => {
			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
			window.removeEventListener("pointercancel", onPointerUp);

			if (!isDraggingRef.current) return;
			isDraggingRef.current = false;
			setIsDragging(false);

			const totalDeltaX = upEv.clientX - dragStartXRef.current;
			const elapsedMs = Math.max(1, Date.now() - dragStartTimeRef.current);
			const velocity = totalDeltaX / elapsedMs;

			// If swiped right past 50px OR flicked with velocity > 0.3 px/ms
			if (totalDeltaX > 50 || (totalDeltaX > 20 && velocity > 0.3)) {
				dismissToast();
			} else {
				// Snap back to 0
				setDragX(0);
				if (!isHoveredRef.current && !isDismissingRef.current) {
					setIsPaused(false);
					startTimeRef.current = Date.now();
					startTimer(remainingTimeRef.current);
				}
			}
		};

		window.addEventListener("pointermove", onPointerMove, { passive: true });
		window.addEventListener("pointerup", onPointerUp, { passive: true });
		window.addEventListener("pointercancel", onPointerUp, { passive: true });
	};

	const opacity = isDismissing
		? 0
		: isDragging
		? Math.max(0.1, 1 - Math.max(0, dragX) / 320)
		: 1;

	const transform = isDismissing
		? "translate3d(140%, 0, 0)"
		: isDragging
		? `translate3d(${dragX}px, 0, 0)`
		: dragX !== 0
		? "translate3d(0, 0, 0)"
		: undefined;

	const transition = isDragging
		? "none"
		: isDismissing
		? "transform 0.24s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.2s ease"
		: "transform 0.32s cubic-bezier(0.175, 0.885, 0.32, 1.25), opacity 0.2s ease, box-shadow 0.25s ease";

	return (
		<div
			className={`user-not-select popup mac-toast ${popup.type || "info"} ${
				isPaused ? "popup-paused" : ""
			} ${isDragging ? "popup-dragging" : ""} ${isDismissing ? "popup-dismissing" : ""}`}
			style={{
				transform,
				opacity,
				transition,
				cursor: isDragging ? "grabbing" : "grab"
			}}
			onMouseEnter={handleMouseEnter}
			onMouseLeave={handleMouseLeave}
			onPointerDown={handlePointerDown}
			role="alert"
			aria-live="polite"
		>
			<div className="popup-message-wrap">
				<p className="popup-message">{popup.message}</p>
			</div>
			<div
				className="popup-progress"
				style={{
					animationDuration: `${duration}ms`,
					animationPlayState: isPaused ? "paused" : "running"
				}}
			/>
		</div>
	);
}

class Methods {
        initAOS() {
                AOS.init({
                        duration: 1000,
                        offset: 100,
                        once: true,
                        easing: "ease-in-out",
                });
        }

        renderBillViewer(billUrl, onClose) {
                return <BillViewerModal billUrl={billUrl} onClose={onClose} />;
        }

        refreshAOS() {
                AOS.refresh();
        }

        generateRandomString(length) {
                const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()-_=+[]{}|;:,.<>?/~`";
                let result = "";
                const charactersLength = characters.length;

                for (let index = 0; index < length; index += 1) {
                        result += characters.charAt(Math.floor(Math.random() * charactersLength));
                }

                return result;
        }

        generateRandomNumber(length) {
                const characters = "0123456789`";
                let result = "";
                const charactersLength = characters.length;

                for (let index = 0; index < length; index += 1) {
                        result += characters.charAt(Math.floor(Math.random() * charactersLength));
                }

                return result;
        }

        formatDateTime = (date) => {
                const day = String(date.getDate()).padStart(2, "0");
                const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                const month = monthNames[date.getMonth()];
                const year = date.getFullYear();
                let hours = date.getHours();
                const minutes = String(date.getMinutes()).padStart(2, "0");
                const seconds = String(date.getSeconds()).padStart(2, "0");
                const ampm = hours >= 12 ? "PM" : "AM";
                hours = hours % 12 || 12;
                return `${day}-${month}-${year} ${String(hours).padStart(2, "0")}:${minutes}:${seconds} ${ampm}`;
        }

        getInitials(name) {
                if (!name) return "";
                const parts = name.trim().split(" ");
                if (parts.length === 1) {
                        return parts[0][0].toUpperCase();
                } else {
                        return (parts[0][0] + parts[1][0]).toUpperCase();
                }
        }

        generateuuid() {
                return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
                        const random = (Math.random() * 16) | 0;
                        const value = char === "x" ? random : (random & 0x3) | 0x8;
                        return value.toString(16);
                });
        }

        secureHash(mainKey, unqkey, unqid, id) {
                const combined = mainKey + unqkey + unqid;
                let hash = id;

                for (let index = 0; index < combined.length; index += 1) {
                        hash = ((hash << 5) + hash) + combined.charCodeAt(index);
                }

                return (hash >>> 0).toString(16) + unqkey.slice(0, 10);
        }

        setCookie(name, value, durationInMinutes = 120) {
                const expires = new Date();
                expires.setTime(expires.getTime() + durationInMinutes * 60 * 1000);
                document.cookie = `${name}=${encodeURIComponent(JSON.stringify(value))};expires=${expires.toUTCString()};path=/`;
        }

        getCookie(name) {
                const value = `; ${document.cookie}`;
                const parts = value.split(`; ${name}=`);

                if (parts.length === 2) {
                        try {
                                const cookieValue = decodeURIComponent(parts.pop().split(";").shift());

                                try {
                                        return JSON.parse(cookieValue);
                                } catch {
                                        return cookieValue;
                                }
                        } catch (error) {
                                console.error("Cookie parsing failed", error);
                                return null;
                        }
                }

                return null;
        }

        deleteCookie(name) {
                try {
                        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;`;
                } catch (error) {
                        console.error("Error deleting cookie:", error);
                }
        }

        normalizePath(pathname = "") {
                const normalizedPath = String(pathname || "").trim();
                if (!normalizedPath) return "/";

                const withLeadingSlash = normalizedPath.startsWith("/") ? normalizedPath : `/${normalizedPath}`;
                return withLeadingSlash.split(/[?#]/)[0] || "/";
        }

        isGuestOnlyPath(pathname = "") {
                const guestOnlyPaths = new Set([
                        "/login",
                        "/register",
                        "/verify/otp",
                        "/reset/password",
                ]);

                return guestOnlyPaths.has(this.normalizePath(pathname));
        }

        rememberRedirectAfterLogin(pathname = "") {
                const redirectPath = String(pathname || "").trim();
                if (!redirectPath || this.isGuestOnlyPath(redirectPath)) return;

                try {
                        localStorage.setItem("redirectAfterLogin", redirectPath);
                } catch (error) {
                        console.error("Unable to store redirect path", error);
                }
        }

        getRedirectAfterLogin(defaultPath = "/home") {
                try {
                        const redirectPath = localStorage.getItem("redirectAfterLogin");
                        if (!redirectPath || this.isGuestOnlyPath(redirectPath)) {
                                return defaultPath;
                        }

                        return redirectPath;
                } catch (error) {
                        console.error("Unable to read redirect path", error);
                        return defaultPath;
                }
        }

        clearRedirectAfterLogin() {
                try {
                        localStorage.removeItem("redirectAfterLogin");
                } catch (error) {
                        console.error("Unable to clear redirect path", error);
                }
        }

        getServiceType(type = 1) {
                if (type === 1) {
                        return "Dine in";
                }

                if (type === 2) {
                        return "Take Away";
                }

                if (type === 3) {
                        return "Reservation";
                }

                return "Invalid Service";
        }

        checkLoginStatus() {
                let userData = this.getCookie("customerdata");
                if (!userData) {
                        try {
                                const local = localStorage.getItem("customerdata");
                                if (local) userData = JSON.parse(local);
                        } catch (e) { }
                }
                if (!userData || !userData.email) {
                        return { status: 400, data: {} };
                }

                return { status: 200, data: userData };
        }

        checkSelectedTable() {
                const tableData = this.getCookie("selectedTable");
                if (!tableData || !tableData.id) {
                        return { status: 400, data: {} };
                }

                return { status: 200, data: tableData };
        }

        checkTakeAway() {
                const takeawayData = this.getCookie("takeaway");
                if (!takeawayData || !takeawayData.redirecturl) {
                        return { status: 400, data: {} };
                }

                return { status: 200, data: takeawayData };
        }

        formatDate(dateString) {
                const date = new Date(dateString);
                const day = String(date.getDate()).padStart(2, "0");
                const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
                const month = monthNames[date.getMonth()];
                const year = date.getFullYear();

                return `${day}-${month}-${year}`;
        }

        formatReadableDate(dateString) {
                const options = {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        hour12: true,
                };

                const date = new Date(dateString);
                return date.toLocaleString("en-US", options);
        }

        showLoader(customClass = "") {
                return (
                        <div className={`loader-center ${customClass}`.trim()}>
                                <img
                                        src={cafeurl}
                                        alt="Loading Animation"
                                        className="loading-image"
                                />
                        </div>
                );
        }

        showPopup(setPopup, popupTimerRef, message, type = "error", duration = 5000) {
                const uniqueKey = Date.now();
                setPopup({ message, type, visible: true, key: uniqueKey, duration });

                if (popupTimerRef?.current) {
                        clearTimeout(popupTimerRef.current);
                }

                popupTimerRef.current = setTimeout(() => {
                        setPopup((prev) => ({ ...prev, visible: false }));
                }, duration);
        }

        hidePopup(setPopup, popupTimerRef) {
                if (popupTimerRef?.current) {
                        clearTimeout(popupTimerRef.current);
                }

                setPopup((prev) => ({ ...prev, visible: false }));
        }

        renderClosedBanner(cafeStatus) {
                if (!cafeStatus || cafeStatus.isOpen !== false) return null;
                const reason = cafeStatus.reason || "hours";
                let icon = "schedule";
                let heading = "Cafe is Currently Closed";
                if (reason === "break") {
                        icon = "coffee";
                        heading = cafeStatus.activeBreak?.label
                                ? `On ${cafeStatus.activeBreak.label}`
                                : "Cafe is on a Break";
                } else if (reason === "day") {
                        icon = "event_busy";
                        heading = "Cafe is Closed Today";
                }
                return (
                        <div className="cafe-closed-banner user-not-select" role="status">
                                <div className="cafe-closed-icon-wrap">
                                        <span className="material-symbols-outlined">{icon}</span>
                                </div>
                                <div className="cafe-closed-copy">
                                        <strong>{heading}</strong>
                                        <span>
                                                {cafeStatus.message ||
                                                        "Ordering is currently paused. You can still browse the menu and view your order history."}
                                        </span>
                                </div>
                                {cafeStatus.hoursText && (
                                        <span className="cafe-closed-hours-pill">
                                                {cafeStatus.hoursText}
                                        </span>
                                )}
                        </div>
                );
        }

        renderPopup(popup, onClose) {
                const popupType = popup?.type || "info";

                const getMeta = () => {
                        switch (popupType) {
                                case "success":
                                        return { icon: "check_circle", title: "Success" };
                                case "error":
                                        return { icon: "error", title: "Error" };
                                case "warning":
                                        return { icon: "warning", title: "Warning" };
                                case "info":
                                        return { icon: "info", title: "Info" };
                                default:
                                        return { icon: "notifications", title: "Notice" };
                        }
                };

                const { icon, title } = getMeta();
                const durationMs = popup?.duration || 5000;

                return popup.visible ? (
                        <div
                                className={`user-not-select popup ${popupType}`}
                                key={popup.key}
                                style={{ "--popup-duration": `${durationMs}ms` }}
                                role="status"
                                aria-live="polite"
                        >
                                <div className="popup-icon-badge">
                                        <span className="material-symbols-outlined popup-icon">
                                                {icon}
                                        </span>
                                </div>
                                <div className="popup-message-wrap">
                                        <span className="popup-title">{title}</span>
                                        <p className="popup-message">{popup.message}</p>
                                </div>
                                <button
                                        type="button"
                                        className="popup-close-btn"
                                        onClick={onClose}
                                        aria-label="Close notification"
                                >
                                        <span className="material-symbols-outlined">close</span>
                                </button>
                                <div className="popup-progress"></div>
                        </div>
                ) : null;
        }

        toggleSidebar(setter, value = null) {
                setter((prev) => (value !== null ? value : !prev));
        }

        toggleState(setter, value = null) {
                setter((prev) => (value !== null ? value : !prev));
        }

        renderDateCard(dateString) {
                const date = new Date(dateString);

                const day = date.getDate();
                const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
                const month = monthNames[date.getMonth()];
                const year = date.getFullYear();

                return (
                        <div className="common-date-card">
                                <div className="day">{day}</div>
                                <div className="month">{month}</div>
                                <div className="divider"></div>
                                <div className="year">{year}</div>
                        </div>
                );
        }

        renderStars = (rating = 0) => {
                const totalStars = 5;

                return (
                        <div className="star-rating">
                                {Array.from({ length: totalStars }).map((_, index) => {
                                        const starValue = index + 1;

                                        let starClass = "empty";
                                        if (rating >= starValue) {
                                                starClass = "full";
                                        } else if (rating >= starValue - 0.5) {
                                                starClass = "half";
                                        }

                                        return (
                                                <span key={index} className={`material-symbols-outlined ms-icon-fill star ${starClass}`}>
                                                        kid_star
                                                </span>
                                        );
                                })}
                        </div>
                );
        };

        noDataFound(image = Config.nodatafoundimg) {
                return (
                        <nav className="loader-container">
                                <img
                                        src={image}
                                        alt="No data Found"
                                        className="notfound-image m-0"
                                />
                        </nav>
                );
        }

        tooltip(text, element, position = "top") {
                return (
                        <div className={`tooltip-wrapper ${position}`}>
                                {element}
                                <span className="tooltip-box">{text}</span>
                        </div>
                );
        }

        loadRazorpayScript() {
                return new Promise((resolve) => {
                        const script = document.createElement("script");
                        script.src = "https://checkout.razorpay.com/v1/checkout.js";
                        script.onload = () => resolve(true);
                        script.onerror = () => resolve(false);
                        document.body.appendChild(script);
                });
        }
}

export default Methods;
