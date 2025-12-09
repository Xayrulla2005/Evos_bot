import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import TelegramBot from 'node-telegram-bot-api';
import { Bot } from './schema/bot.schema';
import { Model } from 'mongoose';

@Injectable()
export class BotService {
  private bot: TelegramBot;
  private ownerId: number = Number(process.env.OWNER_ID);

  // Kategoriyalar va mahsulotlar
  private categories = {
    Lavash: ["Mini Lavash", "Sirniy Lavash", "Oddiy Lavash", "Dvoynoy Lavash", "Max Lavash"],
    Donar: ["Mini Donar", "Oddiy Donar", "Dvoynoy Donar", "Lavash Donar", "Super Donar"],
    Burger: ["Cheeseburger", "Chicken Burger", "Double Burger", "Veggie Burger", "Super Burger"],
    Ichimliklar: ["Coca Cola", "Fanta", "Sprite", "Choy", "Kofe"]
  };

  // Har bir mahsulot uchun narx va rasm (soddalashtirilgan)
  private products: Record<string, { price: number; image?: string }> = {
    "Mini Lavash": { price: 20000 },
    "Sirniy Lavash": { price: 25000 },
    "Oddiy Lavash": { price: 22000 },
    "Dvoynoy Lavash": { price: 30000 },
    "Max Lavash": { price: 35000 },
    "Mini Donar": { price: 15000 },
    "Oddiy Donar": { price: 18000 },
    "Dvoynoy Donar": { price: 25000 },
    "Lavash Donar": { price: 20000 },
    "Super Donar": { price: 30000 },
    "Cheeseburger": { price: 25000 },
    "Chicken Burger": { price: 27000 },
    "Double Burger": { price: 35000 },
    "Veggie Burger": { price: 23000 },
    "Super Burger": { price: 40000 },
    "Coca Cola": { price: 8000 },
    "Fanta": { price: 8000 },
    "Sprite": { price: 8000 },
    "Choy": { price: 5000 },
    "Kofe": { price: 10000 }
  };

  // Foydalanuvchi sessiyalari (cart)
  private sessions = new Map<number, { cart: Record<string, number> }>();

  constructor(@InjectModel(Bot.name) private botModel: Model<Bot>) {
    this.bot = new TelegramBot(process.env.BOT_TOKEN as string, { polling: true });

    // COMMANDS
    this.bot.setMyCommands([
      { command: "/start", description: "Botni ishga tushirish" },
      { command: "/service", description: "Xizmatdan foydalanish" }
    ]);

    // START
    this.bot.onText(/\/start/, async (msg) => {
      const chatId = msg.chat.id;
      const firstname = msg.from?.first_name || "";

      let user = await this.botModel.findOne({ chatId });

      if (!user && chatId !== this.ownerId) {
        await this.botModel.create({ chatId, username: firstname });
        this.bot.sendMessage(chatId, "Evosga xush kelibsiz.");
        this.bot.sendMessage(this.ownerId, `Yangi foydalanuvchi: ${firstname}`);
      } else {
        this.bot.sendMessage(chatId, "Botga qaytganingizdan xursandmiz.");
      }
    });

    // ALL MESSAGES
    this.bot.on("message", async (msg) => {
      const chatId = msg.chat.id;
      const user = await this.botModel.findOne({ chatId });

      if (!user && msg.text !== "/start") {
        return this.bot.sendMessage(chatId, "Iltimos /start tugmasini bosing.");
      }

      // 1️⃣ LOCATION QABUL QILISH
      if (msg.location) {
        const { latitude, longitude } = msg.location;
        await this.botModel.updateOne({ chatId }, { location: { latitude, longitude } });
        return this.bot.sendMessage(chatId, "Lokatsiya qabul qilindi.");
      }

      // 2️⃣ CONTACT QABUL QILISH
      if (msg.contact) {
        const phone = msg.contact.phone_number;
        await this.botModel.updateOne({ chatId }, { phone });
        return this.bot.sendMessage(chatId, "Telefon raqami qabul qilindi.");
      }

      // 3️⃣ SERVICE MENU
      if (msg.text === "/service") {
        const userData = await this.botModel.findOne({ chatId });

        if (!userData?.location) {
          return this.bot.sendMessage(chatId, "Iltimos lokatsiyangizni yuboring.", {
            reply_markup: {
              keyboard: [[{ text: "Lokatsiya yuborish", request_location: true }]],
              resize_keyboard: true
            }
          });
        }

        if (!userData?.phone) {
          return this.bot.sendMessage(chatId, "Iltimos telefon raqamingizni yuboring.", {
            reply_markup: {
              keyboard: [[{ text: "Kontakt yuborish", request_contact: true }]],
              resize_keyboard: true
            }
          });
        }

        return this.bot.sendMessage(chatId, "Xizmatlar ro'yxati:", {
          reply_markup: {
            keyboard: [
              [{ text: "Menyu" }],
              [{ text: "Cart" }]
            ],
            resize_keyboard: true
          }
        });
      }

      // 4️⃣ ASOSIY MENYU
      if (msg.text === "Menyu") {
        return this.bot.sendMessage(chatId, "Kategoriyani tanlang:", {
          reply_markup: {
            keyboard: [
              [{ text: "Lavash" }, { text: "Donar" }],
              [{ text: "Burger" }, { text: "Ichimliklar" }],
              [{ text: "Cart" }],
              [{ text: "Ortga" }]
            ],
            resize_keyboard: true
          }
        });
      }

      // 5️⃣ KATEGORIYA MAHSULOTLARI
      if (msg.text && this.categories[msg.text]) {
  const productsList = this.categories[msg.text];

  const keyboard: TelegramBot.KeyboardButton[][] = [];
  for (let i = 0; i < productsList.length; i += 2) {
    const row: TelegramBot.KeyboardButton[] = [];
    row.push({ text: productsList[i] });
    if (productsList[i + 1]) row.push({ text: productsList[i + 1] });
    keyboard.push(row);
  }
  keyboard.push([{ text: "Ortga" }]);

  return this.bot.sendMessage(chatId, `${msg.text} mahsulotlaridan birini tanlang:`, {
    reply_markup: { keyboard, resize_keyboard: true }
  });
}

      // 6️⃣ CART
      if (msg.text === "Cart") {
        const session = this.sessions.get(chatId);
        if (!session || Object.keys(session.cart).length === 0) {
          return this.bot.sendMessage(chatId, "Savat bo'sh.");
        }

        let cartMessage = "Savatdagi mahsulotlar:\n\n";
        let total = 0;
        for (const key in session.cart) {
          const qty = session.cart[key];
          const product = this.products[key];
          const subtotal = product.price * qty;
          total += subtotal;
          cartMessage += `${key} x${qty} — ${subtotal} so'm\n`;
        }
        cartMessage += `\nJami: ${total} so'm`;

        return this.bot.sendMessage(chatId, cartMessage, {
          reply_markup: {
            keyboard: [
              [{ text: "Payment" }],
              [{ text: "Ortga" }]
            ],
            resize_keyboard: true
          }
        });
      }

      // 7️⃣ PAYMENT
      if (msg.text === "Payment") {
        const session = this.sessions.get(chatId);
        if (!session || Object.keys(session.cart).length === 0) {
          return this.bot.sendMessage(chatId, "Savat bo'sh, iltimos mahsulot qo‘shing.");
        }

        const totalPrice = Object.keys(session.cart).reduce((sum, key) => {
          const product = this.products[key];
          const quantity = session.cart[key];
          return sum + (product.price * quantity);
        }, 0);

        const telegramAmount = totalPrice * 100;

        return this.bot.sendInvoice(
          chatId,
          "Test to'lov",
          "Bu test invoice",
          "test_payload_123",
          process.env.PAYMENT_TOKEN as string,
          "UZS",
          [{ label: "Jami to'lov", amount: telegramAmount }],
          {
            need_name: false,
            need_phone_number: false,
            need_email: false,
            need_shipping_address: false,
            is_flexible: false
          }
        );
      }

      // 8️⃣ BACK
      if (msg.text === "Ortga") {
        return this.bot.sendMessage(chatId, "Bosh menyu:", {
          reply_markup: {
            keyboard: [
              [{ text: "Menyu" }],
              [{ text: "Lokatsiya yuborish", request_location: true }],
              [{ text: "Kontakt yuborish", request_contact: true }]
            ],
            resize_keyboard: true
          }
        });
      }

      // 9️⃣ MAHSULOTNI SAVATGA QO‘SHISH / BUYURTMA
      if (msg.text && this.products[msg.text]) {
        const product = this.products[msg.text];
        return this.bot.sendMessage(chatId, `${msg.text} — ${product.price} so'm`, {
          reply_markup: {
            inline_keyboard: [
              [
                { text: "Buyurtma berish", callback_data: `order_${msg.text}` },
                { text: "Savatga qo‘shish", callback_data: `basket_${msg.text}` }
              ]
            ]
          }
        });
      }
    });

    // 10️⃣ CALLBACK HANDLER
    this.bot.on("callback_query", async (query) => {
      const chatId = query.message?.chat.id;
      const data = query.data;
      if (!chatId || !data) return;

      const [action, productName] = data.split("_");

      if (!this.sessions.has(chatId)) this.sessions.set(chatId, { cart: {} });
      const session = this.sessions.get(chatId)!;

      if (action === "order") {
        return this.bot.sendMessage(chatId, `${productName} uchun buyurtma qabul qilindi!`);
      }

      if (action === "basket") {
        if (session.cart[productName]) session.cart[productName] += 1;
        else session.cart[productName] = 1;

        return this.bot.sendMessage(chatId, `${productName} savatga qo'shildi.`);
      }
    });
  }
}
