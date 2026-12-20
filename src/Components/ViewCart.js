import { API as SharedAPI, Method as SharedMethod } from "../config/Init.js";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar.js";
import AOS from "aos";
import "aos/dist/aos.css";
import "./ViewCart.css";

const BackendApis = SharedAPI;
const Methods = SharedMethod;

export default function ViewCart() {
  const customerdata = Methods.checkLoginStatus();
  const tabledata = Methods.checkSelectedTable();
  const [cartItems, setCartItems] = useState([]);
  const [totalPrice, setTotalPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCartEmpty, setIsCartEmpty] = useState(false);
  const [popup, setPopup] = useState({ message: "", type: "", visible: false });
  const popupTimer = useRef(null);
  const navigate = useNavigate();
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [cafeStatus, setCafeStatus] = useState(null);
  const [removingIds, setRemovingIds] = useState({});
  const removalTimersRef = useRef({});

  const showPopup = (message, type = "error") => {
    Methods.showPopup(setPopup, popupTimer, message, type, 5000);
  };

  useEffect(() => {
    AOS.init({ duration: 800, once: true });
    if (customerdata.status !== 200) {
      localStorage.setItem("redirectAfterLogin", window.location.pathname);
      navigate("/login");
      return;
    }

    if (tabledata.status !== 200) {
      navigate("/dine-in/select-table");
      return;
    }

    const loadSettings = async () => {
      try {
        const res = await BackendApis.GetSettings();
        if (res?.status === 200 && res?.data?.cafeStatus) {
          setCafeStatus(res.data.cafeStatus);
        }
      } catch (e) {}
    };
    loadSettings();

    const handleScroll = () => {
      if (window.scrollY > 400) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }
    };

    window.addEventListener("scroll", handleScroll);
    const timers = removalTimersRef.current;
    return () => {
      window.removeEventListener("scroll", handleScroll);
      Object.values(timers).forEach((t) => clearTimeout(t));
    };
  }, [navigate]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tableNo = tabledata?.data?.table_no || "N/A";
  const clientName = customerdata?.data?.name || "Customer";
  const clientEmail = customerdata?.data?.email || "";
  const totalItems = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const selectedDishes = cartItems.length;

  const calculateTotalPrice = useCallback((items) => {
    const subtotal = items.reduce((acc, item) => acc + (Number(item.price) * Number(item.quantity || 1)), 0);
    setTotalPrice(subtotal);
  }, []);

  const fetchCartItems = useCallback(async () => {
    setLoading(true);
    setError(null);

    const savedCart = Methods.getCookie("addtocart");
    let itemsToDisplay = Array.isArray(savedCart) && savedCart.length > 0 ? savedCart : [];

    const custId = customerdata.data?._id;
    if (custId) {
      try {
        const dbCartRes = await BackendApis.GetActiveCart(custId, 1);
        if (dbCartRes?.status === 200 && Array.isArray(dbCartRes.data?.items) && dbCartRes.data.items.length > 0) {
          itemsToDisplay = dbCartRes.data.items;
          Methods.setCookie("addtocart", itemsToDisplay, 30);
        } else if (itemsToDisplay.length > 0) {
          await BackendApis.SyncActiveCart(
            custId,
            1,
            itemsToDisplay,
            tabledata.data?.id || "",
            tabledata.data?.table_no || ""
          );
        }
      } catch (e) {
        console.error("Error fetching active cart from DB:", e);
      }
    }

    if (itemsToDisplay && itemsToDisplay.length > 0) {
      setCartItems(itemsToDisplay);
      setIsCartEmpty(false);
      calculateTotalPrice(itemsToDisplay);
    } else {
      setCartItems([]);
      setIsCartEmpty(true);
      setError("Your cart is empty.");
    }
    setLoading(false);
  }, [calculateTotalPrice, customerdata.data?._id, tabledata.data?.id, tabledata.data?.table_no]);

  useEffect(() => {
    fetchCartItems();
  }, [fetchCartItems]);

  const handleQuantityChange = async (foodid, newQuantity) => {
    if (newQuantity < 1) return;

    const updatedItems = cartItems.map((item) => {
      if (item.foodid === foodid) {
        return { ...item, quantity: newQuantity };
      }
      return item;
    });

    setCartItems(updatedItems);
    calculateTotalPrice(updatedItems);
    Methods.setCookie("addtocart", updatedItems, 30);

    const custId = customerdata.data?._id;
    if (custId) {
      BackendApis.UpdateActiveCartQuantity(custId, 1, foodid, newQuantity).catch((e) =>
        console.error("Error updating active cart quantity in DB:", e)
      );
    }
  };

  const handleRemoveItem = async (foodid) => {
    if (removingIds[foodid]) return;

    // Start iPhone notification slide-left + collapse animation
    setRemovingIds((prev) => ({ ...prev, [foodid]: true }));

    // Persist removal immediately in background
    const custId = customerdata.data?._id;
    if (custId) {
      BackendApis.RemoveActiveCartItem(custId, 1, foodid).catch((e) =>
        console.error("Error removing item from active cart in DB:", e)
      );
    }

    // Remove from state after slide + smooth height collapse completes
    removalTimersRef.current[foodid] = setTimeout(() => {
      setCartItems((prev) => {
        const updatedItems = prev.filter((item) => item.foodid !== foodid);
        calculateTotalPrice(updatedItems);
        Methods.setCookie("addtocart", updatedItems, 30);
        if (updatedItems.length === 0) {
          setIsCartEmpty(true);
          setError("Your cart is empty.");
        }
        return updatedItems;
      });
      setRemovingIds((prev) => {
        const next = { ...prev };
        delete next[foodid];
        return next;
      });
      delete removalTimersRef.current[foodid];
    }, 440);
  };

  const handleOrderPlaced = async () => {
    if (isPlacingOrder) return;
    if (cafeStatus && cafeStatus.isOpen === false) {
      showPopup(cafeStatus.message || "Cafe is currently closed. Ordering is unavailable right now.", "warning");
      return;
    }
    setIsPlacingOrder(true);

    try {
      const cartData = {
        customerid: customerdata.data._id,
        servicetype: 1,
        data: cartItems.map((item) => ({
          foodid: item.foodid,
          foodcode: item.foodcode || "",
          foodname: item.foodname || "",
          quantity: item.quantity || 1,
          price: item.price || "0",
          imageurl: item.imageurl || "",
          servicetype: 1
        })),
        totalamount: parseInt(totalPrice),
      };

      const response = await BackendApis.AddtoCart(cartData);

      if (response.status === 200) {
        Methods.deleteCookie("addtocart");
        BackendApis.ClearActiveCart(customerdata.data._id, 1).catch((e) =>
          console.error("Error clearing DB cart:", e)
        );
        showPopup("Order placed successfully!", "success");

        setTimeout(() => {
          navigate(`/order/summery/${tabledata.data.id}`);
        }, 1200);
      } else {
        if (response.cafeClosed) {
          setCafeStatus((prev) => ({ ...(prev || {}), isOpen: false, message: response.message }));
        }
        showPopup(response.message || "Failed to place order.", "error");
        setIsPlacingOrder(false);
      }
    } catch (err) {
      showPopup("Something went wrong. Please try again.", "error");
      setIsPlacingOrder(false);
    }
  };

  if (loading) return (
    <div className="full-height-page">
      <div className="loader-wrap">
        {Methods.showLoader()}
        <p className="loading-text">PREPARING YOUR FEAST</p>
      </div>
    </div>
  );

  return (
    <div className="cart-page-wrapper user-not-select">
      <Navbar />
      {Methods.renderPopup(popup, () => Methods.hidePopup(setPopup, popupTimer))}

      <header className="cart-header-v2" data-aos="fade-down">
        <div className="cart-header-main">
          <span className="material-symbols-outlined header-icon">shopping_cart</span>
          <div className="cart-header-copy">
            <span className="cart-header-tag">Dine-In Cart</span>
            <h1>Your Cart</h1>
          </div>
        </div>
        <div className="cart-context-board">
          <div className="context-board-intro">
            <span className="material-symbols-outlined">room_service</span>
            <div>
              <p>Everything for your table is in one place.</p>
              <small>Review dishes, fine-tune quantities, and send the order to the kitchen when you're ready.</small>
            </div>
          </div>

          <div className="context-board-grid">
            <div className="context-detail-card">
              <span className="context-detail-label main-color">Table</span>
              <div className="context-detail-value">
                <span className="material-symbols-outlined">table_restaurant</span>
                <strong>{tableNo}</strong>
              </div>
            </div>

            <div className="context-detail-card">
              <span className="context-detail-label main-color">Name</span>
              <div className="context-detail-value">
                <span className="material-symbols-outlined">person</span>
                <strong>{clientName}</strong>
              </div>
            </div>

            {clientEmail ? (
              <div className="context-detail-card context-detail-card-email">
                <span className="context-detail-label main-color">Email</span>
                <div className="context-detail-value">
                  <span className="material-symbols-outlined">alternate_email</span>
                  <strong>{clientEmail}</strong>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="cart-container-v2">
        {Methods.renderClosedBanner(cafeStatus)}
        {isCartEmpty || cartItems.length === 0 ? (
          <div className="empty-cart-v2" data-aos="zoom-in">
            <span className="material-symbols-outlined">shopping_bag</span>
            <h2>Your cart is empty...</h2>
            <p>Ready to discover some spectacular flavors?</p>
            <div className="empty-cart-actions">
              <button className="main-btn" onClick={() => navigate(`/dine-in/menu/${tabledata.data.id}`)}>
                Explore Menu
              </button>
              <button className="main-btn" onClick={() => {
                setTimeout(() => {
                  navigate(`/order/summery/${tabledata.data.id}`);
                }, 1200);
              }}>
                Orders
              </button>
            </div>
          </div>
        ) : (
          <div className="cart-grid-layout">
            <section className="cart-items-column">
              {cartItems.map((item, idx) => {
                const basePrice = parseFloat(item.price) || 0;
                const qty = Number(item.quantity || 1);
                const lineTotal = basePrice * qty;
                const isRemoving = Boolean(removingIds[item.foodid]);
                return (
                  <div
                    key={item.foodid}
                    className={`cart-item-collapse ${isRemoving ? "removing" : ""}`}
                  >
                    <div className="cart-item-collapse-inner">
                      <div
                        className={`cart-item-modern ${isRemoving ? "slide-remove-left" : ""}`}
                        data-aos="fade-up"
                        data-aos-delay={idx * 50}
                      >
                        <div className="item-thumb">
                          <img src={item.imageurl} alt={item.foodname} />
                        </div>

                        <div className="item-content">
                          <div className="item-top-row">
                            <div className="item-title-block">
                              <h3>{item.foodname}</h3>
                              <span className="item-unit-price">
                                ₹{basePrice.toFixed(2)} each
                              </span>
                            </div>
                            <button
                              type="button"
                              className="delete-icon-btn"
                              onClick={() => handleRemoveItem(item.foodid)}
                              disabled={isRemoving}
                              aria-label={`Remove ${item.foodname}`}
                              title="Remove item"
                            >
                              <span className="material-symbols-outlined">delete_outline</span>
                            </button>
                          </div>

                          <div className="item-divider" />

                          <div className="item-bottom-row">
                            <div className="qty-stepper">
                              <button
                                type="button"
                                onClick={() => handleQuantityChange(item.foodid, qty - 1)}
                                disabled={isRemoving || qty <= 1}
                                aria-label="Decrease quantity"
                              >
                                <span className="material-symbols-outlined">remove</span>
                              </button>
                              <span className="qty-val">{qty}</span>
                              <button
                                type="button"
                                onClick={() => handleQuantityChange(item.foodid, qty + 1)}
                                disabled={isRemoving}
                                aria-label="Increase quantity"
                              >
                                <span className="material-symbols-outlined">add</span>
                              </button>
                            </div>

                            <div className="item-price-inline">
                              {qty > 1 && (
                                <span className="item-price-calc">
                                  ₹{basePrice.toFixed(2)} × {qty} =
                                </span>
                              )}
                              <div className="item-price-glow">₹{lineTotal.toFixed(2)}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>

            <aside className="cart-summary-column" data-aos="fade-left">
              <div className="checkout-panel checkout-panel-compact">
                <div className="checkout-compact-header">
                  <div>
                    <span className="checkout-kicker">Order Summary</span>
                  </div>
                </div>

                <div className="checkout-inline-stats">
                  <div className="checkout-inline-stat">
                    <span className="checkout-inline-stat-span main-color">Dishes</span>
                    <span className="checkout-inline-stat-strong">{selectedDishes}</span>
                  </div>
                  <div className="checkout-inline-stat">
                    <span className="checkout-inline-stat-span main-color">Items</span>
                    <span className="checkout-inline-stat-strong">{totalItems}</span>
                  </div>

                  <div className="checkout-inline-stat">
                    <span className="checkout-inline-stat-span main-color">Amount</span>
                    <span className="checkout-inline-stat-strong">₹{totalPrice.toFixed(2)}</span>
                  </div>
                </div>

                <div className="summary-cta-group">
                  <button
                    className="main-btn width-100 place-order-btn"
                    onClick={handleOrderPlaced}
                    disabled={isPlacingOrder || cafeStatus?.isOpen === false}
                  >
                    <span className="material-symbols-outlined">
                      {cafeStatus?.isOpen === false ? "schedule" : "check_circle"}
                    </span>
                    {cafeStatus?.isOpen === false
                      ? "Cafe Closed"
                      : isPlacingOrder
                      ? "Placing Order..."
                      : "Place Order"}
                  </button>

                  <div className="summary-footer-actions">
                    <button className="summary-ghost-btn" onClick={() => navigate(`/dine-in/menu/${tabledata.data.id}`)}>
                      <span className="material-symbols-outlined">add</span> Add More
                    </button>
                    <button className="summary-ghost-btn" onClick={() => navigate(`/order/summery/${tabledata.data.id}`)}>
                      <span className="material-symbols-outlined">history</span> History
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      <button
        className={`scroll-top-btn ${showScrollTop ? 'visible' : ''}`}
        onClick={scrollToTop}
        aria-label="Scroll to top"
      >
        <span className="material-symbols-outlined">keyboard_arrow_up</span>
      </button>
    </div>
  );
}
