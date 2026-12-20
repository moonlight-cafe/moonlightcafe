import { API as SharedAPI, Method as SharedMethod } from "../config/Init.js";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar.js";
import "./ViewMenu.css";
import AOS from "aos";
import "aos/dist/aos.css";

const BackendApis = SharedAPI;
const Methods = SharedMethod;

export default function UserOrderMenu() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const customerdata = Methods.checkLoginStatus();
  const tabledata = Methods.checkSelectedTable();
  const [categories, setCategories] = useState([]);
  const [foodItems, setFoodItems] = useState([]);
  const [addedItems, setAddedItems] = useState([]);
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [popup, setPopup] = useState({ message: "", type: "", visible: false });
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [animatingItemId, setAnimatingItemId] = useState(null);
  const [tableFreedModal, setTableFreedModal] = useState(false);
  const [cafeStatus, setCafeStatus] = useState(null);
  const popupTimer = useRef(null);
  const navigate = useNavigate();

  const categoryBtnRefs = useRef({});
  const pillContainerRef = useRef(null);
  const isClickScrolling = useRef(false);
  const scrollAnimFrameRef = useRef(null);

  useEffect(() => {
    const handleUserScrollInterrupt = () => {
      if (isClickScrolling.current) {
        if (scrollAnimFrameRef.current) {
          window.cancelAnimationFrame(scrollAnimFrameRef.current);
          scrollAnimFrameRef.current = null;
        }
        isClickScrolling.current = false;
      }
    };

    window.addEventListener("wheel", handleUserScrollInterrupt, { passive: true });
    window.addEventListener("touchmove", handleUserScrollInterrupt, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleUserScrollInterrupt);
      window.removeEventListener("touchmove", handleUserScrollInterrupt);
      if (scrollAnimFrameRef.current) {
        window.cancelAnimationFrame(scrollAnimFrameRef.current);
      }
    };
  }, []);

  const showPopup = (message, type = "error") => {
    Methods.showPopup(setPopup, popupTimer, message, type);
  };

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;

      if (currentScrollY > 400) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }

      if (isClickScrolling.current) return;

      if (currentScrollY < 180) {
        if (selectedCategory !== "All") {
          setSelectedCategory("All");
          if (pillContainerRef.current) {
            pillContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
          }
        }
        return;
      }

      const navCapsule = document.querySelector(".nav-sticky-capsule");
      const capsuleHeight = navCapsule ? navCapsule.offsetHeight : 140;
      const isMobile = window.innerWidth <= 600;
      const stickyTop = isMobile ? 70 : 90;
      const threshold = stickyTop + capsuleHeight + 35;

      const isBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 50;

      const visibleCategories = categories.filter((cat) =>
        foodItems.some(
          (item) =>
            item.categorycode === cat.code &&
            item.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
            (!showFavoritesOnly || favoriteIds.includes(item._id))
        )
      );

      if (visibleCategories.length === 0) return;

      if (isBottom) {
        const lastCat = visibleCategories[visibleCategories.length - 1];
        if (lastCat && selectedCategory !== lastCat.code) {
          setSelectedCategory(lastCat.code);
          const btn = categoryBtnRefs.current[lastCat.code];
          if (btn && pillContainerRef.current) {
            const container = pillContainerRef.current;
            container.scrollTo({
              left: Math.max(0, btn.offsetLeft - container.offsetWidth / 2 + btn.offsetWidth / 2),
              behavior: "smooth",
            });
          }
        }
        return;
      }

      let currentActiveCat = null;
      for (const cat of visibleCategories) {
        const section = document.getElementById(`cat-section-${cat.code}`);
        if (section) {
          const rect = section.getBoundingClientRect();
          if (rect.top <= threshold) {
            currentActiveCat = cat.code;
          }
        }
      }

      if (currentActiveCat && currentActiveCat !== selectedCategory) {
        setSelectedCategory(currentActiveCat);
        const btn = categoryBtnRefs.current[currentActiveCat];
        if (btn && pillContainerRef.current) {
          const container = pillContainerRef.current;
          container.scrollTo({
            left: Math.max(0, btn.offsetLeft - container.offsetWidth / 2 + btn.offsetWidth / 2),
            behavior: "smooth",
          });
        }
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [categories, foodItems, searchQuery, selectedCategory, showFavoritesOnly, favoriteIds]);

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

    const fetchData = async () => {
      try {
        const [catRes, foodRes, tablesRes, settingsRes] = await Promise.all([
          BackendApis.FetchCategories(),
          BackendApis.FetchFoodItems(),
          BackendApis.FreeTables(),
          BackendApis.GetSettings().catch(() => null),
        ]);

        if (settingsRes?.status === 200 && settingsRes?.data?.cafeStatus) {
          setCafeStatus(settingsRes.data.cafeStatus);
        }

        // Check if our table was freed by admin
        const allTables = tablesRes.data || [];
        const currentTable = allTables.find((t) => t._id === tabledata.data.id);

        if (currentTable && (currentTable.isavailable === 1 || (currentTable.usedby && currentTable.usedby !== customerdata.data._id))) {
          Methods.deleteCookie("selectedTable");
          Methods.deleteCookie("addtocart");
          setTableFreedModal(true);
          return;
        }

        setCategories(catRes.data || []);
        setFoodItems(foodRes.data || []);

        const cartCookie = Methods.getCookie("addtocart");
        let initialItems = Array.isArray(cartCookie) ? cartCookie : [];

        const customer = Methods.checkLoginStatus();
        if (customer.status === 200) {
          const custId = customer.data._id;
          const [favRes, activeCartRes] = await Promise.all([
            BackendApis.FetchFavItems(custId),
            BackendApis.GetActiveCart(custId, 1)
          ]);

          if (favRes && favRes.status === 200) {
            const favIds = (favRes.data || []).map((fav) => fav._id);
            setFavoriteIds(favIds);
          }

          if (activeCartRes?.status === 200 && Array.isArray(activeCartRes.data?.items) && activeCartRes.data.items.length > 0) {
            initialItems = activeCartRes.data.items;
            Methods.setCookie("addtocart", initialItems, 30);
          } else if (initialItems.length > 0) {
            BackendApis.SyncActiveCart(
              custId,
              1,
              initialItems,
              tabledata.data?.id || "",
              tabledata.data?.table_no || ""
            ).catch((e) => console.error("Error initial syncing cart to DB:", e));
          }
        }
        setAddedItems(initialItems);
      } catch (err) {
        console.error("Error fetching data:", err);
        setError("Failed to load menu. Please check your connection.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [navigate]);

  const addToCartWithAnim = (item) => {
    if (cafeStatus && cafeStatus.isOpen === false) {
      showPopup(cafeStatus.message || "Cafe is currently closed. Ordering is unavailable right now.", "warning");
      return;
    }
    addToCart(item);
    setAnimatingItemId(item._id);
    setTimeout(() => setAnimatingItemId(null), 600);
  };

  const addToCart = (foodItem) => {
    const customerdata = Methods.getCookie("customerdata");
    const tabledata = Methods.getCookie("selectedTable");

    if (!customerdata._id) return navigate("/login");
    if (!tabledata.id) return navigate("/dine-in/select-table");

    const existingItem = addedItems.find((item) => item.foodid === foodItem._id);

    let updatedItems;
    if (existingItem) {
      updatedItems = addedItems.map((item) =>
        item.foodid === foodItem._id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      );
    } else {
      const newItem = {
        foodid: foodItem._id,
        foodcode: foodItem.code,
        foodname: foodItem.name,
        price: foodItem.price,
        quantity: 1,
        imageurl: foodItem.url,
      };
      updatedItems = [...addedItems, newItem];
    }

    setAddedItems(updatedItems);
    Methods.setCookie("addtocart", updatedItems, 30);

    const custId = customerdata._id || customerdata.data?._id;
    const tblId = tabledata.id || tabledata.data?.id || "";
    const tblNo = tabledata.table_no || tabledata.data?.table_no || "";
    if (custId) {
      BackendApis.SyncActiveCart(custId, 1, updatedItems, tblId, tblNo).catch((e) =>
        console.error("Error syncing active cart to DB:", e)
      );
    }
  };

  const handleToggleFavorite = async (item) => {
    if (customerdata.status !== 200) {
      localStorage.setItem("redirectAfterLogin", window.location.pathname);
      navigate("/login");
      return;
    }

    const customerId = customerdata.data._id;

    if (favoriteIds.includes(item._id)) {
      try {
        const res = await BackendApis.RemoveFavItems(customerId, item._id, item.name);

        if (res.status === 200) {
          setFavoriteIds((prev) => prev.filter((id) => id !== item._id));
          showPopup(res.message, "success");
        }
      } catch (err) {
        console.error("Remove favorite error:", err);
      }
    } else {
      try {
        const res = await BackendApis.AddFavItems(customerId, item._id, item.code, item.name);

        if (res.status === 200) {
          setFavoriteIds((prev) => [...prev, item._id]);
          showPopup(res.message, "success");
        }
      } catch (err) {
        console.error("Add favorite error:", err);
      }
    }
  };

  const returnHome = () => {
    navigate("/home");
  };

  const smoothScrollTo = (targetY, onComplete) => {
    if (scrollAnimFrameRef.current) {
      window.cancelAnimationFrame(scrollAnimFrameRef.current);
    }

    const startY = window.pageYOffset || window.scrollY;
    const distance = targetY - startY;
    if (Math.abs(distance) < 5) {
      window.scrollTo(0, targetY);
      if (onComplete) onComplete();
      return;
    }

    // Dynamic duration: 800ms - 1300ms for a gentle, luxurious glide
    const duration = Math.min(1300, Math.max(800, Math.abs(distance) * 0.45));
    let startTime = null;

    const easeInOutCubic = (t) => {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    };

    const step = (currentTime) => {
      if (!startTime) startTime = currentTime;
      const timeElapsed = currentTime - startTime;
      const progress = Math.min(timeElapsed / duration, 1);
      const ease = easeInOutCubic(progress);

      window.scrollTo(0, startY + distance * ease);

      if (progress < 1) {
        scrollAnimFrameRef.current = window.requestAnimationFrame(step);
      } else {
        window.scrollTo(0, targetY);
        scrollAnimFrameRef.current = null;
        if (onComplete) onComplete();
      }
    };

    scrollAnimFrameRef.current = window.requestAnimationFrame(step);
  };

  const handleCategoryClick = (categoryCode) => {
    if (categoryCode === "All") {
      setSelectedCategory("All");
      isClickScrolling.current = true;
      if (pillContainerRef.current) {
        pillContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
      }

      smoothScrollTo(0, () => {
        isClickScrolling.current = false;
      });
      return;
    }

    setSelectedCategory(categoryCode);
    const section = document.getElementById(`cat-section-${categoryCode}`);
    if (section) {
      isClickScrolling.current = true;

      const btn = categoryBtnRefs.current[categoryCode];
      if (btn && pillContainerRef.current) {
        const container = pillContainerRef.current;
        container.scrollTo({
          left: Math.max(0, btn.offsetLeft - container.offsetWidth / 2 + btn.offsetWidth / 2),
          behavior: "smooth",
        });
      }

      const navCapsule = document.querySelector(".nav-sticky-capsule");
      const capsuleHeight = navCapsule ? navCapsule.offsetHeight : 140;
      const isMobile = window.innerWidth <= 600;
      const stickyTop = isMobile ? 70 : 90;
      const totalOffset = stickyTop + capsuleHeight + 15;

      let element = section;
      let elementPosition = 0;
      while (element) {
        elementPosition += element.offsetTop;
        element = element.offsetParent;
      }

      const offsetPosition = Math.max(0, elementPosition - totalOffset);

      smoothScrollTo(offsetPosition, () => {
        isClickScrolling.current = false;
      });
    }
  };

  const scrollToTop = () => {
    handleCategoryClick("All");
  };

  const handleViewCart = () => {
    if (cafeStatus?.isOpen === false) {
      showPopup(
        cafeStatus.message || "Cafe is currently closed. Ordering is unavailable right now.",
        "error"
      );
      return;
    }
    const selectedTable = Methods.getCookie("selectedTable");
    const tableNo = selectedTable.redirecturl || selectedTable.id || "";
    if (!tableNo) {
      return navigate("/dine-in/select-table");
    }
    navigate(`/view-cart/${tableNo}`);
  };

  const handleToggleFavoritesFilter = () => {
    setShowFavoritesOnly((prev) => !prev);
    handleCategoryClick("All");
  };

  const filteredItems = foodItems.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFav = !showFavoritesOnly || favoriteIds.includes(item._id);
    return matchesSearch && matchesFav;
  });

  const displayedCategories = showFavoritesOnly
    ? categories.filter((cat) => filteredItems.some((i) => i.categorycode === cat.code))
    : categories;

  if (loading) return (
    <div className="full-height-page user-not-select">
      <div className="loader-wrap">
        {Methods.showLoader()}
        <p style={{ color: 'var(--primary)', marginTop: '20px', fontWeight: '800', letterSpacing: '1px' }}>EXPLORING FLAVORS</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="full-height-page user-not-select">
      <div className="no-results-v3">
        <span className="material-symbols-outlined" style={{ color: '#ff4757' }}>cloud_off</span>
        <h2>{error}</h2>
        <button className="main-btn mt-20" onClick={returnHome}>Return Home</button>
      </div>
    </div>
  );

  return (
    <div className="viewmenu-wrapper user-not-select">
      <Navbar />
      {Methods.renderPopup(popup, () => Methods.hidePopup(setPopup, popupTimer))}

      <header className="menu-minimal-header" data-aos="fade-down">
        <h1>Order Menu</h1>
      </header>

      {Methods.renderClosedBanner(cafeStatus)}

      <div className="nav-sticky-capsule">
        <div className="search-filter-row" data-aos="fade-up">
          <div className="search-field-modern">
            <span className="material-symbols-outlined">search</span>
            <input
              type="text"
              placeholder="What are you craving?"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <label className={`fav-filter-check ${showFavoritesOnly ? "checked" : ""}`}>
            <input
              type="checkbox"
              checked={showFavoritesOnly}
              onChange={handleToggleFavoritesFilter}
            />
            <span className="fav-check-box" aria-hidden="true">
              <span className="material-symbols-outlined">check</span>
            </span>
            <span className="fav-check-label">Favourites</span>
            {/* <span className="fav-check-count">({favoriteIds.length})</span> */}
          </label>
        </div>

        <div className="category-scroll-pill" ref={pillContainerRef} data-aos="fade-up" data-aos-delay="100">
          <button
            ref={(el) => (categoryBtnRefs.current["All"] = el)}
            className={`cat-item-btn ${selectedCategory === "All" ? "active" : ""}`}
            onClick={() => handleCategoryClick("All")}
          >All</button>
          {displayedCategories.map(cat => (
            <button
              key={cat.code}
              ref={(el) => (categoryBtnRefs.current[cat.code] = el)}
              className={`cat-item-btn ${selectedCategory === cat.code ? "active" : ""}`}
              onClick={() => handleCategoryClick(cat.code)}
            >{cat.name}</button>
          ))}
        </div>
      </div>

      <main className="menu-main-container">
        {categories.map((cat, catIdx) => {
          const items = filteredItems.filter(i => i.categorycode === cat.code);
          if (items.length === 0) return null;

          return (
            <div key={cat._id} id={`cat-section-${cat.code}`} className="cat-section">
              <h2 className="cat-title-glow main-color" data-aos="fade-up">
                <span className="material-symbols-outlined fs-40">award_meal</span>
                {cat.name}
              </h2>
              <div className="food-glow-grid ">
                {items.map((item, idx) => (
                  <div className="food-card-v3" key={item._id} data-aos="zoom-in" data-aos-delay={idx * 50}>
                    <div className="card-v3-img">
                      <img src={item.url} alt={item.name} />
                      <button
                        className={`fav-btn-float ${favoriteIds.includes(item._id) ? 'active' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFavorite(item);
                        }}
                      >
                        <span className="material-symbols-outlined">
                          {favoriteIds.includes(item._id) ? 'favorite' : 'favorite_border'}
                        </span>
                      </button>
                    </div>

                    <div className="card-v3-info">
                      <div className="food-info-top">
                        <h4>{item.name}</h4>
                        <span className="food-v3-price">₹{parseFloat(item.price).toFixed(2)}</span>
                      </div>
                      <p className="food-v3-desc">{item.description || "Indulge in our carefully prepared dish, featuring fresh ingredients and signature seasonings."}</p>

                      <div className="card-v3-actions">
                        {(addedItems || []).some((i) => i.foodid === item._id) ? (
                          <div className={`item-added-pill ${animatingItemId === item._id ? "pop-anim" : ""}`}>
                            <span className="material-symbols-outlined">check_circle</span>
                            Added
                          </div>
                        ) : cafeStatus?.isOpen === false ? (
                          <button
                            type="button"
                            className="info-btn-v3 order-closed-btn"
                            disabled
                          >
                            <span className="material-symbols-outlined">schedule</span>
                            Closed
                          </button>
                        ) : (
                          <button
                            className={`info-btn-v3 ${animatingItemId === item._id ? "pop-anim" : ""}`}
                            onClick={() => addToCartWithAnim(item)}
                          >
                            <span className="material-symbols-outlined">add_shopping_cart</span>
                            Add to Cart
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <div className="no-results-v3">
            <span className="material-symbols-outlined">
              {showFavoritesOnly ? "favorite_border" : "restaurant_menu"}
            </span>
            <h2>
              {showFavoritesOnly
                ? searchQuery.trim()
                  ? "No favourite items match your search."
                  : "You haven't added any favourite items yet."
                : "We couldn't find anything matching your search."}
            </h2>
            <button
              className="main-btn mt-20"
              onClick={() => {
                setSearchQuery("");
                setShowFavoritesOnly(false);
                handleCategoryClick("All");
              }}
            >
              {showFavoritesOnly ? "Show All Items" : "Reset Selection"}
            </button>
          </div>
        )}
      </main>

      <div className="view-cart-fab" data-aos="fade-up">
        <button
          className={`main-btn ${cafeStatus?.isOpen === false ? "order-closed-btn" : ""}`}
          onClick={handleViewCart}
          disabled={cafeStatus?.isOpen === false}
        >
          <span className="material-symbols-outlined">shopping_cart_checkout</span>
          <span className="fab-text">View Cart{addedItems && addedItems.length > 0 ? ` (${addedItems.reduce((acc, it) => acc + (it.quantity || 1), 0)})` : ""}</span>
        </button>
      </div>

      <button
        className={`scroll-top-btn ${showScrollTop ? 'visible' : ''}`}
        onClick={scrollToTop}
        aria-label="Scroll to top"
      >
        <span className="material-symbols-outlined">keyboard_arrow_up</span>
      </button>

      {tableFreedModal && (
        <div className="modal-overlay user-not-select" style={{ zIndex: 9999999999 }}>
          <div className="modal-content-select alert-modal width-40" style={{ textAlign: 'center', margin: 'auto' }}>
            <span className="material-symbols-outlined modal-icon required fs-50">table_restaurant</span>
            <h3 className="modal-title fs-25 required">Table Released</h3>
            <p className="modal-description fs-20" style={{ color: '#ffffffcc', margin: '15px 0' }}>
              Your table has been freed by the cafe management. You have been removed from this table.
            </p>
            <p className="note fs-18" style={{ color: 'var(--theme-color)', marginBottom: '25px' }}>
              Please return to the home page or select a table again to place a new order.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
              <button
                className="main-btn plr-40"
                onClick={() => {
                  Methods.deleteCookie("selectedTable");
                  Methods.deleteCookie("addtocart");
                  window.location.href = '/';
                }}
              >
                Go to Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
