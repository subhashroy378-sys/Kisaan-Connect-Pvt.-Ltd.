import { storefront } from "./directory";
import { House, Info, Users, Star, Phone, Package, ShoppingCart, Truck, HandCoins, BadgeCheck, LockKeyhole } from "lucide-react";
import { harvest } from "./harvest";
import {LocationBar} from "./Location";
import footerLogo from "./logo8700.png";
import brandLogo from "./logo7884.png";
import loaderLogo from "./logo40028.png";
import React, { useState } from "react";
import { Products, Farmers, Reviews, Search } from "./Catalog";
export default function Store(props) {
  const {
    data: rawData,
    add,
    user,
    count,
    contact,
    menu,
    setMenu,
    open,
  } = props;
  const data = React.useMemo(() => storefront(rawData), [rawData]);
  const [farm, chooseFarm] = useState("");
  React.useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1281px)");
    const close = () => setMenu(false);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [setMenu]);
  const [shopSelection, resetShop] = useState(0);
  const reviews = [
    ...(data.ratings || []).map(r => ({
      ...r, role: "Verified buyer · " + (data.products.find(p=>p.id===r.sku)?.name || "Kisaan Connect")
    })),
    ...data.reviews,
  ];
  return (
    <>
      {" "}
      <div id="loader">
        <img src={loaderLogo} alt="Kisaan Connect" />
        <div className="loader-text">Growing fresh for you…</div>
      </div>
      <nav id="navbar">
        <div className="nav-left">
          <a className="nav-brand" href="#home">
            <img src={brandLogo} alt="Kisaan Connect" />
            <div className="nav-brand-text">
              <div className="nav-brand-name">
                Kisaan <span>Connect</span>
              </div>
              <div className="nav-brand-sub">Pvt. Ltd.</div>
            </div>
          </a>
          <Search data={data} add={add} view={props.view} />
        </div>{" "}
        <ul className="nav-links">
          <li>
            <a href="#home" className="active">
              Home
            </a>
          </li>
          <li>
            <a href="#about">About</a>
          </li>
          <li>
            <a href="#products">Products</a>
          </li>
          <li>
            <a href="#farmers">Farmers</a>
          </li>
          <li>
            <a href="#testimonials">Reviews</a>
          </li>
          <li>
            <a href="#contact">Contact</a>
          </li>
        </ul>
        <div className="nav-actions">
          <button
            className="nav-btn"
            onClick={(e) => {
              e.preventDefault();
              open("orders");
            }}
          >
            <Package aria-hidden="true" className="store-icon" /> Orders
          </button>
          <button
            className="nav-btn cart-btn" aria-label={"Cart, " + count + " items"}
            onClick={(e) => {
              e.preventDefault();
              open("cart");
            }}
          >
            <ShoppingCart aria-hidden="true" className="store-icon" />{" "}
            <span className="cart-badge" id="cartBadge">
              {count}
            </span>
          </button>

          <button
            className="nav-btn"
            id="loginNavBtn"
            onClick={() => open(user ? "account" : "login")}
          >
            {user?.name || "Login"}
          </button>
          <button
            className={"hamburger " + (menu ? "open" : "")}
            aria-label="Menu"
            aria-controls="mobileMenu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </nav>
      <LocationBar/>
      <div className={"mobile-menu " + (menu ? "open" : "")} id="mobileMenu">
        <Search data={data} add={add} view={props.view} />
        <a href="#home" onClick={() => setMenu(false)}>
          <House aria-hidden="true" className="store-icon" /> Home
        </a>
        <a href="#about" onClick={() => setMenu(false)}>
          <Info aria-hidden="true" className="store-icon" /> About
        </a>
        <a href="#products" onClick={() => setMenu(false)}>
          <img className="mini-harvest" src={harvest.all} alt="" /> Products
        </a>
        <a href="#farmers" onClick={() => setMenu(false)}>
          <Users aria-hidden="true" className="store-icon" /> Farmers
        </a>
        <a href="#testimonials" onClick={() => setMenu(false)}>
          <Star aria-hidden="true" className="store-icon" /> Reviews
        </a>
        <a href="#contact" onClick={() => setMenu(false)}>
          <Phone aria-hidden="true" className="store-icon" /> Contact
        </a>
        <button className="nav-btn" onClick={() => open("orders")}>
          <Package aria-hidden="true" className="store-icon" /> My Orders
        </button>
        <button
          className="nav-btn"
          onClick={() => open(user ? "account" : "login")}
        >
          {user?.name || "Login / Sign Up"}
        </button>
      </div>{" "}
      <section id="home">
        <div className="hero-bg"></div>
        <div className="floating-leaves" id="floatingLeaves" aria-hidden="true"></div>
        <div className="hero-content">
          <div className="hero-badge"><img className="organic-photo" src={harvest.leaves} alt="" /> 100% Natural &amp; Organic</div>
          <h1 className="hero-title">
            Fresh From <span className="gold">Farms</span>
            <br />
            <span className="glow">To Your Doorstep</span>
          </h1>
          <p className="hero-sub">
            Connecting India's hardworking farmers directly with you. No
            middlemen — pure, fresh produce harvested with love, straight from
            the soil to your table.
          </p>
          <div className="hero-btns">
            <a href="#products" className="btn-primary">
              <ShoppingCart aria-hidden="true" className="store-icon" /> Shop Now
            </a>
            <a href="#farmers" className="btn-secondary">
              <Users aria-hidden="true" className="store-icon" /> Meet Farmers
            </a>
          </div>
          <div className="hero-stats">
            {[
              [data.farmers.length, "Farmers"],
              [data.delivered, "Orders Delivered"],
              [data.products.length, "Products"],
              [reviews.length, "Reviews"],
            ].map(([n, label]) => (
              <div className="stat" key={label}>
                <span className="stat-num" data-target={n}>
                  0
                </span>
                <span className="stat-label">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="about">
        <div className="center">
          <div className="section-badge reveal">Why Kisaan Connect</div>
          <h2 className="section-title reveal">
            Rooted in the Earth,
            <br />
            Grown with Care
          </h2>
          <p className="section-sub reveal">
            We believe every meal starts long before it reaches your kitchen —
            in the fields, with the hands of our dedicated farmers.
          </p>
        </div>
        <div className="features-grid">
          <div className="feature-card reveal reveal-delay-1">
            <span className="feature-icon"><img className="organic-photo" src={harvest.leaves} alt="" /></span>
            <div className="feature-title">Farm-Fresh Guarantee</div>
            <p className="feature-text">
              Every product is harvested within 24 hours of delivery, ensuring
              peak freshness and nutrition in every bite.
            </p>
          </div>
          <div className="feature-card reveal reveal-delay-2">
            <span className="feature-icon"><Truck aria-hidden="true" className="store-icon" /></span>
            <div className="feature-title">Same-Day Delivery</div>
            <p className="feature-text">
              Our cold-chain logistics ensure your groceries arrive at your door
              the very same day you order them.
            </p>
          </div>
          <div className="feature-card reveal reveal-delay-3">
            <span className="feature-icon"><HandCoins aria-hidden="true" className="store-icon" /></span>
            <div className="feature-title">Fair Farmer Prices</div>
            <p className="feature-text">
              We cut out middlemen so farmers earn more and you pay less.
              Everyone wins in the Kisaan Connect ecosystem.
            </p>
          </div>
          <div className="feature-card reveal reveal-delay-4">
            <span className="feature-icon"><BadgeCheck aria-hidden="true" className="store-icon" /></span>
            <div className="feature-title">Certified Organic</div>
            <p className="feature-text">
              All our produce is certified organic, free from harmful pesticides
              — pure and safe for your family.
            </p>
          </div>
        </div>
      </section>
      <section id="products">
        <div className="center">
          <div className="section-badge reveal">Our Harvest</div>
          <h2 className="section-title reveal">
            Fresh Products,
            <br />
            Direct from Fields
          </h2>
          <p className="section-sub reveal">
            Seasonal produce, dairy, and grains sourced fresh from verified
            Indian farmers.
          </p>
        </div>
        <Products {...props} data={data} key={shopSelection} farm={farm} chooseFarm={chooseFarm} />
      </section>{" "}
      <section id="farmers">
        <div className="center">
          <div className="section-badge reveal">Meet the Hands</div>
          <h2 className="section-title reveal">
            The Farmers Behind
            <br />
            Every Meal
          </h2>
          <p className="section-sub reveal">
            Browse produce by farm. This demo uses sample locations in Bihar.
          </p>
        </div>
        <div className="farmers-grid" id="farmersGrid">
          <Farmers rows={data.farmers} chooseFarm={id => {chooseFarm(id); resetShop(n => n + 1);}} />
        </div>
      </section>
      <section id="testimonials">
        <div className="center">
          <div className="section-badge reveal">Voices of Trust</div>
          <h2 className="section-title reveal">What Our Community Says</h2>
          <p className="section-sub reveal">
            {data.demo ? "Sample reviews for development" : "Community reviews"}
          </p>
        </div>
        <div className="testimonials-track-wrap">
          <div className="testimonials-track" id="testimonialsTrack">
            <Reviews rows={reviews} />
          </div>
        </div>
      </section>
      <section id="contact">
        <div className="section-badge reveal">Get in Touch</div>
        <h2 className="section-title reveal">We're Here for You</h2>
        <p className="section-sub reveal">
          Questions, feedback, or want to partner as a farmer? We'd love to hear
          from you!
        </p>
        <div className="contact-grid">
          <div className="contact-info-cards">
            <div className="contact-info-card reveal">
              <div className="contact-icon"><Phone aria-hidden="true" className="store-icon" /></div>
              <div>
                <div className="contact-label">Phone</div>
                <div className="contact-value">9798851288 &amp; 7091645935</div>
              </div>
            </div>
            <div className="contact-info-card reveal reveal-delay-1">
              <div className="contact-icon">📧</div>
              <div>
                <div className="contact-label">Email</div>
                <div className="contact-value">
                  <a href="mailto:subhashroy378@gmail.com">
                    subhashroy378@gmail.com
                  </a>
                </div>
              </div>
            </div>
            <div className="contact-info-card reveal reveal-delay-2">
              <div className="contact-icon">📍</div>
              <div>
                <div className="contact-label">Location</div>
                <div className="contact-value" id="contactLoc">
                  India – Serving nationwide
                </div>
              </div>
            </div>
            <div className="contact-info-card reveal reveal-delay-3">
              <div className="contact-icon">🕐</div>
              <div>
                <div className="contact-label">Hours</div>
                <div className="contact-value">Mon–Sat: 6 AM – 9 PM</div>
              </div>
            </div>
            <div className="contact-info-card reveal reveal-delay-4">
              <div className="contact-icon">💼</div>
              <div>
                <div className="contact-label">LinkedIn</div>
                <div className="contact-value">
                  <a href="https://linkedin.com/in/subhash-roy" target="_blank">
                    linkedin.com/in/subhash-roy
                  </a>
                </div>
              </div>
            </div>
          </div>
          <div className="contact-form-box reveal reveal-delay-2">
            <div className="form-title">Send us a Message <img className="organic-photo" src={harvest.leaves} alt="" /></div>
            <form onSubmit={contact}>
              <div className="form-group">
                <label className="form-label">Your Name</label>
                <input
                  type="text"
                  className="form-input"
                  id="cName"
                  name="cName"
                  placeholder="Ramesh Kumar"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email</label>
                <input
                  type="email"
                  className="form-input"
                  id="cEmail"
                  name="cEmail"
                  placeholder="you@email.com"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  type="tel"
                  className="form-input"
                  id="cPhone"
                  name="cPhone"
                  placeholder="9XXXXXXXXX"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Subject</label>
                <input
                  type="text"
                  className="form-input"
                  id="cSubject"
                  name="cSubject"
                  placeholder="How can we help?"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Message</label>
                <textarea
                  className="form-textarea"
                  id="cMsg"
                  required
                  name="cMsg"
                  placeholder="Tell us anything…"
                ></textarea>
              </div>
              <button type="submit" className="form-btn">
                Send Message 🚀
              </button>
              <div className="form-success" id="contactSuccess">
                ✅ Message sent! We'll respond within 24 hours.
              </div>
            </form>
          </div>
        </div>
      </section>
      <footer>
        <div className="footer-grid">
          <div>
            <div className="footer-brand">
              <img src={footerLogo} alt="Kisaan Connect" />
              <div className="footer-brand-text">
                <div className="brand-name">
                  Kisaan <span>Connect</span>
                </div>
                <div className="brand-sub">Pvt. Ltd.</div>
              </div>
            </div>
            <p className="footer-desc">
              Connecting India's farmers with consumers. Fresh, organic,
              delivered straight from the farm to your doorstep. Building a
              better tomorrow, one harvest at a time.
            </p>
            <div className="footer-social">
              <a
                className="social-btn social-fb"
                href="https://facebook.com"
                target="_blank"
                title="Facebook"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.49h-2.79V24C19.61 23.1 24 18.1 24 12.07z" />
                </svg>
              </a>
              <a
                className="social-btn social-ig"
                href="https://instagram.com"
                target="_blank"
                title="Instagram"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </a>
              <a
                className="social-btn social-tw"
                href="https://x.com"
                target="_blank"
                title="X (Twitter)"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
              <a
                className="social-btn social-li"
                href="https://linkedin.com/in/subhash-roy"
                target="_blank"
                title="LinkedIn"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                </svg>
              </a>
              <a
                className="social-btn social-wa"
                href="https://wa.me/919798851288"
                target="_blank"
                title="WhatsApp"
              >
                <svg viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              </a>
            </div>
          </div>
          <div>
            <div className="footer-col-title">Quick Links</div>
            <ul className="footer-links">
              <li>
                <a href="#home">Home</a>
              </li>
              <li>
                <a href="#about">About Us</a>
              </li>
              <li>
                <a href="#products">Products</a>
              </li>
              <li>
                <a href="#farmers">Our Farmers</a>
              </li>
              <li>
                <a href="#contact">Contact</a>
              </li>
            </ul>
          </div>
          <div>
            <div className="footer-col-title">Categories</div>
            <ul className="footer-links">
              <li>
                <a href="#products">Fresh Vegetables</a>
              </li>
              <li>
                <a href="#products">Seasonal Fruits</a>
              </li>
              <li>
                <a href="#products">Dairy &amp; Milk</a>
              </li>
              <li>
                <a href="#products">Organic Grains</a>
              </li>
              <li>
                <a href="#products">Herbs &amp; Spices</a>
              </li>
            </ul>
          </div>
          <div>
            <div className="footer-col-title">My Account</div>
            <ul className="footer-links">
              <li>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    open("login");
                  }}
                >
                  Login / Sign Up
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    open("orders");
                  }}
                >
                  My Orders
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    open("orders");
                  }}
                >
                  Track Delivery
                </a>
              </li>
              <li>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    open("cart");
                  }}
                >
                  My Cart
                </a>
              </li>
              <li>
                <a href="#saved" onClick={e=>{e.preventDefault();open("saved")}}>My wishlist</a>
              </li>
              <li>
                <a href="#contact">Become a Partner</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom">
          <div className="footer-copy">
            © {new Date().getFullYear()} Kisaan Connect Pvt. Ltd. All rights reserved. Made with ❤️
            for Indian Farmers.
          </div>
          <div><LockKeyhole aria-hidden="true" className="store-icon" /> Secure Payments | <img className="organic-photo" src={harvest.leaves} alt="" /> 100% Organic</div>
        </div>
      </footer>
      <button
        className="scroll-top"
        id="scrollTop"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      >
        ▲
      </button>
    </>
  );
}
