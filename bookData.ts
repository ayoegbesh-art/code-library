import { collection, addDoc } from "firebase/firestore";
import { db } from "./firebase";

export const SAMPLE_BOOKS = [
  {
    title: "The Midnight Library",
    author: "Matt Haig",
    genre: "Fiction",
    description: "Between life and death there is a library where every book offers a chance to try another life.",
    available: true,
  },
  {
    title: "Clean Code",
    author: "Robert C. Martin",
    genre: "Programming",
    description: "A handbook of agile software craftsmanship and writing readable, maintainable code.",
    available: true,
  },
  {
    title: "Sapiens",
    author: "Yuval Noah Harari",
    genre: "History",
    description: "A brief history of humankind exploring how Homo sapiens came to shape the world.",
    available: true,
  },
  {
    title: "A Brief History of Time",
    author: "Stephen Hawking",
    genre: "Science",
    description: "An accessible exploration of cosmology, black holes, space, and time.",
    available: true,
  },
  {
    title: "Educated",
    author: "Tara Westover",
    genre: "Biography",
    description: "A memoir about self-invention, resilience, and the transformative power of education.",
    available: true,
  },
];

export async function addSampleBook(
  title: string,
  author: string,
  genre: string,
  description: string
) {
  const docRef = await addDoc(collection(db, "books"), {
    title,
    author,
    genre,
    description,
    available: true,
  });
  return docRef.id;
}

export async function seedSampleBooks() {
  for (const book of SAMPLE_BOOKS) {
    await addDoc(collection(db, "books"), book);
  }
}
