"""Re-runnable seed script for AskDB retail data, test users, and business terms."""

from __future__ import annotations

import os
import random
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from dotenv import load_dotenv
from faker import Faker
from pwdlib import PasswordHash
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import BusinessTerm, Customer, Product, Sale, SaleItem, User
from app.db.session import SessionLocal

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

CATEGORIES = [
    "Electronics",
    "Home & Kitchen",
    "Apparel",
    "Office Supplies",
    "Sports & Outdoors",
]

PRODUCT_CATALOG_BY_CATEGORY = {
    "Electronics": [
        "Wireless Noise-Canceling Headphones",
        "USB-C Fast Charger 65W",
        "Bluetooth Portable Speaker",
        "Mechanical Wireless Keyboard",
        "Ergonomic Optical Mouse",
        "1080p HD Webcam",
        "Smart LED Desk Lamp",
        "27-Inch IPS Monitor",
        "Portable SSD 1TB",
        "True Wireless Earbuds",
    ],
    "Home & Kitchen": [
        "Stainless Steel French Press",
        "Cast Iron Skillet 12-Inch",
        "Ceramic Pour-Over Coffee Set",
        "Bamboo Cutting Board Set",
        "Insulated Water Bottle 32oz",
        "Electric Gooseneck Kettle",
        "Nonstick Frying Pan 10-Inch",
        "Glass Food Storage Containers",
        "Digital Kitchen Scale",
        "Linen Table Runner",
    ],
    "Apparel": [
        "Merino Wool Crewneck Sweater",
        "Organic Cotton T-Shirt",
        "Classic Denim Jacket",
        "Slim Fit Chino Pants",
        "Water-Resistant Windbreaker",
        "Pima Cotton Polo Shirt",
        "Lightweight Down Vest",
        "Everyday Canvas Tote Bag",
        "Thermal Knit Beanie",
        "Breathable Running Socks 3-Pack",
    ],
    "Office Supplies": [
        "Hardcover Dotted Notebook",
        "Gel Ink Pens 12-Pack",
        "Aluminum Laptop Stand",
        "Leather Desk Mat",
        "Adjustable Monitor Riser",
        "Sticky Notes Cube Set",
        "Wire Mesh Desk Organizer",
        "Ergonomic Footrest",
        "Whiteboard Marker Set",
        "Archival File Folders 24-Pack",
    ],
    "Sports & Outdoors": [
        "Non-Slip Yoga Mat 6mm",
        "Resistance Bands Set",
        "Stainless Camping Mug",
        "Ultralight Daypack 20L",
        "Adjustable Jump Rope",
        "Foam Roller 18-Inch",
        "Insulated Cooler Bag",
        "LED Rechargeable Headlamp",
        "Microfiber Travel Towel",
        "Collapsible Trekking Poles",
    ],
}

PRODUCT_COUNT = 50
CUSTOMER_COUNT = 100
SALE_COUNT = 1000


def seed_users(db: Session) -> None:
    ph = PasswordHash.recommended()
    specs = [
        ("Admin User", "admin@gmail.com", "admin@askdb.local", "admin", "SEED_ADMIN_PASSWORD"),
        ("Manager User", "manager@gmail.com", "manager@askdb.local", "manager", "SEED_MANAGER_PASSWORD"),
        ("Employee User", "employee@gmail.com", "employee@askdb.local", "employee", "SEED_EMPLOYEE_PASSWORD"),
    ]
    for name, email, old_email, role, env_key in specs:
        raw_password = os.getenv(env_key)
        if not raw_password or "REPLACE_WITH" in raw_password:
            raise RuntimeError(f"Environment variable {env_key} is missing or still a placeholder.")

        existing_new = db.scalar(select(User).where(User.email == email))
        existing_old = db.scalar(select(User).where(User.email == old_email))

        if existing_new:
            existing_new.name = name
            existing_new.role = role
            if not ph.verify(raw_password, existing_new.password_hash):
                existing_new.password_hash = ph.hash(raw_password)
            if existing_old:
                db.delete(existing_old)
        elif existing_old:
            existing_old.name = name
            existing_old.email = email
            existing_old.role = role
            if not ph.verify(raw_password, existing_old.password_hash):
                existing_old.password_hash = ph.hash(raw_password)
        else:
            db.add(
                User(
                    name=name,
                    email=email,
                    role=role,
                    password_hash=ph.hash(raw_password),
                )
            )
    db.flush()


def seed_business_terms(db: Session) -> None:
    terms = [
        (
            "revenue",
            "Total gross revenue computed across sold line items.",
            "SUM(quantity * unit_price)",
        ),
    ]
    for term, meaning, sql_expression in terms:
        existing = db.get(BusinessTerm, term)
        if existing:
            existing.meaning = meaning
            existing.sql_expression = sql_expression
        else:
            db.add(
                BusinessTerm(
                    term=term,
                    meaning=meaning,
                    sql_expression=sql_expression,
                )
            )
    db.flush()


def seed_retail_data(db: Session) -> tuple[int, int, int, int]:
    fake = Faker()
    Faker.seed(42)
    rng = random.Random(42)

    existing_products = db.scalar(select(func.count(Product.id))) or 0
    existing_customers = db.scalar(select(func.count(Customer.id))) or 0
    existing_sales = db.scalar(select(func.count(Sale.id))) or 0

    if existing_products == 0:
        products = []
        for category, names in PRODUCT_CATALOG_BY_CATEGORY.items():
            for pname in names:
                products.append(
                    Product(
                        name=pname,
                        category=category,
                        price=Decimal(f"{rng.uniform(9.99, 499.99):.2f}"),
                        stock_quantity=rng.randint(5, 250),
                    )
                )
        db.add_all(products)
        db.flush()
    else:
        # Refresh existing placeholder product names in place without altering IDs or sales FKs.
        all_realistic = [
            (cat, pname)
            for cat, names in PRODUCT_CATALOG_BY_CATEGORY.items()
            for pname in names
        ]
        existing_rows = list(db.scalars(select(Product).order_by(Product.id.asc())).all())
        for idx, prod in enumerate(existing_rows):
            cat, pname = all_realistic[idx % len(all_realistic)]
            prod.name = pname if idx < len(all_realistic) else f"{pname} #{idx + 1}"
            prod.category = cat
        db.flush()

    if existing_customers == 0:
        customers = []
        used_emails: set[str] = set()
        for i in range(CUSTOMER_COUNT):
            email = f"customer{i + 1}.{fake.user_name()}@example.com"
            while email in used_emails:
                email = f"customer{i + 1}.{rng.randint(100, 999)}@example.com"
            used_emails.add(email)
            customers.append(Customer(name=fake.name(), email=email))
        db.add_all(customers)
        db.flush()

    if existing_sales == 0:
        all_products = list(db.scalars(select(Product)).all())
        all_customers = list(db.scalars(select(Customer)).all())
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=365)

        sales_batch: list[Sale] = []
        for _ in range(SALE_COUNT):
            seconds_offset = rng.randint(0, 365 * 24 * 60 * 60)
            sale_date = start + timedelta(seconds=seconds_offset)
            customer = rng.choice(all_customers)
            item_count = rng.randint(1, 4)
            chosen_products = rng.sample(all_products, k=item_count)
            sale = Sale(
                customer_id=customer.id,
                sale_date=sale_date,
                items=[
                    SaleItem(
                        product_id=prod.id,
                        quantity=rng.randint(1, 5),
                        unit_price=prod.price,
                    )
                    for prod in chosen_products
                ],
            )
            sales_batch.append(sale)
        db.add_all(sales_batch)

    db.flush()
    return (
        db.scalar(select(func.count(Product.id))) or 0,
        db.scalar(select(func.count(Customer.id))) or 0,
        db.scalar(select(func.count(Sale.id))) or 0,
        db.scalar(select(func.count(SaleItem.id))) or 0,
    )


def main() -> None:
    with SessionLocal() as db:
        seed_users(db)
        seed_business_terms(db)
        products, customers, sales, items = seed_retail_data(db)
        db.commit()
    print(
        f"SEED_OK: users=3 products={products} customers={customers} "
        f"sales={sales} sale_items={items}"
    )


if __name__ == "__main__":
    main()
