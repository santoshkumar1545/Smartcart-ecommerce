from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.catalog import Category, Product, ProductImage, Review
from app.models.commerce import Cart, Coupon
from app.models.user import Address, User, UserPreference, UserProfile


def seed_initial_data(db: Session) -> None:
    """Populate initial categories, sample products, coupons, admin, and demo shopper."""
    # 1. Seed Admin & Demo Shopper
    admin = db.scalar(select(User).where(User.email == "admin@smartcart.com"))
    if not admin:
        admin = User(
            name="SmartCart Admin",
            email="admin@smartcart.com",
            password_hash=hash_password("Admin@1234"),
            auth_provider="local",
            role="admin",
            is_active=True,
            is_profile_completed=True,
        )
        db.add(admin)
        db.flush()
        db.add(UserProfile(user_id=admin.id, full_name="SmartCart Operations Admin", phone="+91 9800000001"))
        db.add(Cart(user_id=admin.id))

    shopper = db.scalar(select(User).where(User.email == "aria@smartcart.com"))
    if not shopper:
        shopper = User(
            name="Aria Sharma",
            email="aria@smartcart.com",
            password_hash=hash_password("Shopper@1234"),
            auth_provider="local",
            role="customer",
            is_active=True,
            is_profile_completed=True,
        )
        db.add(shopper)
        db.flush()
        db.add(UserProfile(user_id=shopper.id, full_name="Aria Sharma", phone="+91 9876543210"))
        db.add(
            Address(
                user_id=shopper.id,
                label="Home",
                recipient_name="Aria Sharma",
                phone="+91 9876543210",
                street_address="42 Residency Road, Indiranagar",
                city="Bengaluru",
                state="Karnataka",
                country="India",
                pin_code="560038",
                is_default=True,
            )
        )
        db.add(
            UserPreference(
                user_id=shopper.id,
                preferred_categories=["Electronics & Audio", "Home & Kitchen", "Fashion & Apparel"],
                fashion_preferences=["Minimalist", "Linen & Cotton", "Sneakers"],
                electronics_preferences=["Wireless Audio", "Smartwatches", "Mechanical Keyboards"],
                home_kitchen_preferences=["Espresso & Coffee", "Smart Lighting"],
                sports_fitness_preferences=["Yoga & Mobility"],
                books_education_preferences=["Design & Architecture", "Technology"],
                budget_min=500,
                budget_max=25000,
                favorite_brands=["Sony", "Nothing", "Nike", "Fellow"],
            )
        )
        db.add(Cart(user_id=shopper.id))

    db.flush()

    # 2. Seed Categories
    categories_seed = [
        {
            "name": "Electronics & Audio",
            "slug": "electronics",
            "description": "Precision headphones, keyboards, smartwatches, and everyday tech.",
            "icon_name": "Cpu",
            "image_url": "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80",
        },
        {
            "name": "Fashion & Apparel",
            "slug": "fashion",
            "description": "Tailored essentials, breathable linen, and modern footwear.",
            "icon_name": "Shirt",
            "image_url": "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?auto=format&fit=crop&w=800&q=80",
        },
        {
            "name": "Home & Kitchen",
            "slug": "home-kitchen",
            "description": "Crafted cookware, pour-over coffee gear, and ambient lighting.",
            "icon_name": "Coffee",
            "image_url": "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=800&q=80",
        },
        {
            "name": "Sports & Fitness",
            "slug": "sports-fitness",
            "description": "Performance gear for running, strength training, and mobility.",
            "icon_name": "Dumbbell",
            "image_url": "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=800&q=80",
        },
        {
            "name": "Books & Education",
            "slug": "books-education",
            "description": "Essential reads on software craft, design systems, and strategy.",
            "icon_name": "BookOpen",
            "image_url": "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=80",
        },
        {
            "name": "Accessories & Lifestyle",
            "slug": "accessories",
            "description": "Everyday carry backpacks, desk organizers, and travel companions.",
            "icon_name": "Watch",
            "image_url": "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=800&q=80",
        },
    ]

    cat_map: dict[str, Category] = {}
    for c_data in categories_seed:
        existing_cat = db.scalar(select(Category).where(Category.slug == c_data["slug"]))
        if not existing_cat:
            existing_cat = Category(**c_data)
            db.add(existing_cat)
            db.flush()
        cat_map[c_data["slug"]] = existing_cat

    # 3. Seed Coupons
    coupons_seed = [
        {
            "code": "SMART10",
            "description": "10% off on orders above ₹1,500 (up to ₹1,500)",
            "discount_type": "percentage",
            "discount_value": 10,
            "min_order_amount": 1500,
            "max_discount_amount": 1500,
            "valid_until": datetime.now(timezone.utc) + timedelta(days=365),
            "usage_limit": 500,
        },
        {
            "code": "WELCOME250",
            "description": "Flat ₹250 off on orders above ₹1,200",
            "discount_type": "fixed",
            "discount_value": 250,
            "min_order_amount": 1200,
            "max_discount_amount": 250,
            "valid_until": datetime.now(timezone.utc) + timedelta(days=365),
            "usage_limit": 1000,
        },
        {
            "code": "PREMIUM15",
            "description": "15% off on orders above ₹5,000 (up to ₹3,000)",
            "discount_type": "percentage",
            "discount_value": 15,
            "min_order_amount": 5000,
            "max_discount_amount": 3000,
            "valid_until": datetime.now(timezone.utc) + timedelta(days=365),
            "usage_limit": 300,
        },
    ]
    for cp in coupons_seed:
        if not db.scalar(select(Coupon).where(Coupon.code == cp["code"])):
            db.add(Coupon(**cp))

    # 4. Seed Products
    if db.scalar(select(Product.id)) is None:
        products_seed = [
            {
                "category": "electronics",
                "name": "Sony WH-1000XM5 Wireless Noise Cancelling Headphones",
                "slug": "sony-wh-1000xm5-wireless-headphones",
                "brand": "Sony",
                "description": "Industry-leading multi-microphone active noise cancellation, 30-hour battery life, crystal-clear hands-free calling, and ultra-comfortable soft fit leather.",
                "price": 29990,
                "discount_price": 24990,
                "stock": 24,
                "sku": "ELEC-SONY-XM5",
                "tags": ["Wireless Audio", "Noise Cancelling", "Studio", "Bluetooth 5.2"],
                "specifications": {"Driver": "30mm Carbon Fiber", "Battery": "30 Hours", "Weight": "250g", "Connectivity": "Bluetooth 5.2 / USB-C"},
                "rating_avg": 4.9,
                "rating_count": 2,
                "sales_count": 148,
                "is_featured": True,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
                    "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "electronics",
                "name": "Keychron K2 Pro QMK Wireless Mechanical Keyboard",
                "slug": "keychron-k2-pro-mechanical-keyboard",
                "brand": "Keychron",
                "description": "Compact 75% hot-swappable wireless mechanical keyboard with PBT keycaps, acoustic foam, and macOS/Windows dual-mode support.",
                "price": 10999,
                "discount_price": 9499,
                "stock": 18,
                "sku": "ELEC-KEY-K2PRO",
                "tags": ["Mechanical Keyboards", "Productivity", "Desk Setup", "Wireless"],
                "specifications": {"Layout": "75% (84 Keys)", "Switches": "Gateron G Pro Brown", "Battery": "4000mAh", "Frame": "CNC Aluminum"},
                "rating_avg": 4.8,
                "rating_count": 1,
                "sales_count": 96,
                "is_featured": True,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80",
                    "https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "electronics",
                "name": "Nothing Ear (2) Hi-Res ANC True Wireless Earbuds",
                "slug": "nothing-ear-2-wireless-earbuds",
                "brand": "Nothing",
                "description": "Iconic transparent acoustic design with LHDC 5.0 Hi-Res Audio, personalized sound profile, and adaptive 40dB noise cancellation.",
                "price": 9999,
                "discount_price": 7999,
                "stock": 35,
                "sku": "ELEC-NTH-EAR2",
                "tags": ["Wireless Audio", "Earbuds", "Minimalist", "ANC"],
                "specifications": {"Driver": "11.6mm Custom", "Playback": "36 Hours w/ Case", "Water Resistance": "IP54 Buds"},
                "rating_avg": 4.6,
                "rating_count": 1,
                "sales_count": 184,
                "is_featured": False,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "electronics",
                "name": "Garmin Venu 3 AMOLED Fitness Smartwatch",
                "slug": "garmin-venu-3-amoled-smartwatch",
                "brand": "Garmin",
                "description": "Bright 1.4-inch AMOLED display with 14-day battery life, Body Battery energy monitoring, sleep coach, and 30+ built-in GPS sports apps.",
                "price": 44990,
                "discount_price": 39990,
                "stock": 12,
                "sku": "ELEC-GRM-VENU3",
                "tags": ["Smartwatches", "Fitness Tracking", "AMOLED", "GPS"],
                "specifications": {"Display": "1.4\" AMOLED", "Battery": "Up to 14 days", "Water Rating": "5 ATM"},
                "rating_avg": 4.8,
                "rating_count": 1,
                "sales_count": 52,
                "is_featured": True,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "fashion",
                "name": "Andamen Breathable Belgian Linen Overshirt",
                "slug": "andamen-belgian-linen-overshirt",
                "brand": "Andamen",
                "description": "Woven from 100% European flax linen with mother-of-pearl buttons and a relaxed tailored drape built for warm-weather layering.",
                "price": 4490,
                "discount_price": 3590,
                "stock": 30,
                "sku": "FASH-AND-LINEN",
                "tags": ["Minimalist", "Linen & Cotton", "Smart Casual"],
                "specifications": {"Fabric": "100% European Linen", "Fit": "Tailored Relaxed", "Care": "Cold Gentle Wash"},
                "rating_avg": 4.7,
                "rating_count": 1,
                "sales_count": 88,
                "is_featured": True,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?auto=format&fit=crop&w=900&q=80",
                    "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "fashion",
                "name": "Nike Air Max Pulse Roam Lifestyle Sneakers",
                "slug": "nike-air-max-pulse-roam-sneakers",
                "brand": "Nike",
                "description": "Point-loaded Air cushioning meets durable textile overlays and rugged waffle traction for all-day urban exploration.",
                "price": 12795,
                "discount_price": 10495,
                "stock": 22,
                "sku": "FASH-NIKE-PULSE",
                "tags": ["Sneakers", "Streetwear", "Everyday Comfort"],
                "specifications": {"Upper": "Ripstop Mesh & Suede", "Cushioning": "270° Air Unit", "Outsole": "High-Abrasion Rubber"},
                "rating_avg": 4.8,
                "rating_count": 1,
                "sales_count": 134,
                "is_featured": True,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
                    "https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "fashion",
                "name": "Uniqlo Supima Cotton Crewneck Capsule Pack (3-Pack)",
                "slug": "uniqlo-supima-cotton-crewneck-pack",
                "brand": "Uniqlo",
                "description": "Ultra-soft extra-long staple Supima cotton tees engineered to retain structure and deep pigment wash after wash.",
                "price": 2990,
                "discount_price": 2490,
                "stock": 55,
                "sku": "FASH-UNQ-SUPIMA",
                "tags": ["Minimalist", "Linen & Cotton", "Essentials"],
                "specifications": {"Material": "100% Supima Cotton", "GSM": "190 GSM", "Pack": "3 Colors (Chalk, Sage, Charcoal)"},
                "rating_avg": 4.6,
                "rating_count": 1,
                "sales_count": 210,
                "is_featured": False,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "home-kitchen",
                "name": "Fellow Stagg EKG Electric Pour-Over Kettle",
                "slug": "fellow-stagg-ekg-electric-kettle",
                "brand": "Fellow",
                "description": "Precision gooseneck kettle with degree-by-degree PID temperature control, built-in brew stopwatch, and matte obsidian finish.",
                "price": 16500,
                "discount_price": 14490,
                "stock": 14,
                "sku": "HOME-FLW-STAGG",
                "tags": ["Espresso & Coffee", "Minimalist", "Kitchen Craft"],
                "specifications": {"Capacity": "0.9 Liters", "Power": "1200W Quick Heat", "Temp Range": "40°C - 100°C"},
                "rating_avg": 4.9,
                "rating_count": 1,
                "sales_count": 79,
                "is_featured": True,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "home-kitchen",
                "name": "Philips Hue Play Smart Gradient Desk Light Bar",
                "slug": "philips-hue-play-smart-light-bar",
                "brand": "Philips",
                "description": "16 million colors with warm-to-cool tunable daylight presets, voice assistant integration, and effortless desk/TV mounting.",
                "price": 6999,
                "discount_price": 5799,
                "stock": 26,
                "sku": "HOME-PHL-HUEBAR",
                "tags": ["Smart Lighting", "Desk Setup", "Ambient"],
                "specifications": {"Lumens": "530 lm", "Color Temp": "2000K-6500K", "Lifespan": "25,000 hrs"},
                "rating_avg": 4.5,
                "rating_count": 1,
                "sales_count": 112,
                "is_featured": False,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "home-kitchen",
                "name": "Le Creuset Signature Cast Iron Dutch Oven (4.2L)",
                "slug": "le-creuset-cast-iron-dutch-oven",
                "brand": "Le Creuset",
                "description": "Heirloom enameled French cast iron engineered for slow braising, sourdough baking, and even heat retention from stove to table.",
                "price": 26900,
                "discount_price": 23500,
                "stock": 9,
                "sku": "HOME-LEC-DUTCH42",
                "tags": ["Cookware", "Artisan", "Heirloom"],
                "specifications": {"Capacity": "4.2 Liters", "Diameter": "24 cm", "Heat Safe": "Up to 260°C"},
                "rating_avg": 5.0,
                "rating_count": 1,
                "sales_count": 44,
                "is_featured": True,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1584990347449-a2d4c2c044c9?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "sports-fitness",
                "name": "Manduka PRO 6mm High-Density Performance Yoga Mat",
                "slug": "manduka-pro-6mm-yoga-mat",
                "brand": "Manduka",
                "description": "Closed-cell zero-moisture surface with unmatched joint cushioning and lifetime durability guarantee for studio and home practice.",
                "price": 9499,
                "discount_price": 7999,
                "stock": 20,
                "sku": "SPRT-MND-PRO6",
                "tags": ["Yoga & Mobility", "Home Gym", "Eco-Friendly"],
                "specifications": {"Thickness": "6mm", "Dimensions": "180cm x 66cm", "Weight": "3.4 kg"},
                "rating_avg": 4.9,
                "rating_count": 1,
                "sales_count": 67,
                "is_featured": True,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "sports-fitness",
                "name": "Bowflex SelectTech 552 Adjustable Dumbbell (Single)",
                "slug": "bowflex-selecttech-552-adjustable-dumbbell",
                "brand": "Bowflex",
                "description": "Replaces 15 sets of weights with a single precision dial ranging from 2 kg to 24 kg for compact full-body strength workouts.",
                "price": 17999,
                "discount_price": 15499,
                "stock": 15,
                "sku": "SPRT-BWF-552",
                "tags": ["Strength Training", "Home Gym", "Compact"],
                "specifications": {"Weight Range": "2 - 24 kg", "Increments": "15 Settings", "Tray": "Included"},
                "rating_avg": 4.8,
                "rating_count": 1,
                "sales_count": 91,
                "is_featured": False,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "books-education",
                "name": "Designing Data-Intensive Applications (Martin Kleppmann)",
                "slug": "designing-data-intensive-applications-book",
                "brand": "O'Reilly Media",
                "description": "The definitive guide to the architecture, reliability, scalability, and maintainability behind modern distributed software systems.",
                "price": 1850,
                "discount_price": 1490,
                "stock": 42,
                "sku": "BOOK-ORL-DDIA",
                "tags": ["Technology", "Software Architecture", "Engineering"],
                "specifications": {"Pages": "616", "Format": "Paperback", "Publisher": "O'Reilly Media"},
                "rating_avg": 5.0,
                "rating_count": 1,
                "sales_count": 265,
                "is_featured": True,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1532012197267-da84d127e765?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "books-education",
                "name": "The Design of Everyday Things — Revised Edition",
                "slug": "design-of-everyday-things-don-norman",
                "brand": "Basic Books",
                "description": "Don Norman's timeless classic on human-centered design, affordances, and intuitive product experiences.",
                "price": 999,
                "discount_price": 749,
                "stock": 60,
                "sku": "BOOK-BSC-DOET",
                "tags": ["Design & Architecture", "UX", "Product Craft"],
                "specifications": {"Pages": "368", "Author": "Don Norman", "Format": "Paperback"},
                "rating_avg": 4.8,
                "rating_count": 1,
                "sales_count": 173,
                "is_featured": False,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "accessories",
                "name": "Bellroy Classic Backpack Plus (24L Weatherproof)",
                "slug": "bellroy-classic-backpack-plus-24l",
                "brand": "Bellroy",
                "description": "Recycled woven fabric backpack with padded 16-inch laptop vault, contoured lumbar support, and concealed quick-access pockets.",
                "price": 14900,
                "discount_price": 12900,
                "stock": 19,
                "sku": "ACC-BLR-BP24",
                "tags": ["Everyday Carry", "Minimalist", "Travel"],
                "specifications": {"Capacity": "24L", "Laptop Sleeve": "Up to 16\"", "Material": "Recycled Ripstop"},
                "rating_avg": 4.7,
                "rating_count": 1,
                "sales_count": 83,
                "is_featured": True,
                "is_trending": False,
                "images": [
                    "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
                ],
            },
            {
                "category": "accessories",
                "name": "Orbitkey Desk Mat & Magnetic Cable Dock",
                "slug": "orbitkey-desk-mat-vegan-leather",
                "brand": "Orbitkey",
                "description": "Dual-layer vegan leather and recycled felt desk mat with a concealed document hideaway and movable magnetic cable holder.",
                "price": 6490,
                "discount_price": 5490,
                "stock": 28,
                "sku": "ACC-ORB-DESKMAT",
                "tags": ["Desk Setup", "Minimalist", "Productivity"],
                "specifications": {"Size": "Large (896 x 423 mm)", "Surface": "Vegan Leather & Felt"},
                "rating_avg": 4.7,
                "rating_count": 1,
                "sales_count": 105,
                "is_featured": False,
                "is_trending": True,
                "images": [
                    "https://images.unsplash.com/photo-1593062096033-9a26b09da705?auto=format&fit=crop&w=900&q=80",
                ],
            },
        ]

        for p_data in products_seed:
            cat_slug = p_data.pop("category")
            img_urls = p_data.pop("images")
            product = Product(category_id=cat_map[cat_slug].id, **p_data)
            db.add(product)
            db.flush()

            for idx, url in enumerate(img_urls):
                db.add(
                    ProductImage(
                        product_id=product.id,
                        image_url=url,
                        alt_text=product.name,
                        is_primary=(idx == 0),
                        sort_order=idx,
                    )
                )

            db.add(
                Review(
                    user_id=shopper.id,
                    product_id=product.id,
                    rating=5 if product.rating_avg >= 4.8 else 4,
                    title="Thoughtful build & reliable performance",
                    comment=f"Been using the {product.name} daily—craftsmanship and value exceed expectations.",
                )
            )

    db.commit()
