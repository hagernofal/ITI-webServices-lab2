const db = require("../../db/database");
const { GraphQLError } = require("graphql");

const resolvers = {
  Query: {
    authors: () => db.prepare("SELECT * FROM authors").all(),
    author: (_, { id }) =>
      db.prepare("SELECT * FROM authors WHERE id = ?").get(id),
    books: (_, { authorId }) =>
      authorId
        ? db.prepare("SELECT * FROM books WHERE author_id = ?").all(authorId)
        : db.prepare("SELECT * FROM books").all(),
    book: (_, { id }) => db.prepare("SELECT * FROM books WHERE id = ?").get(id),
    loans: (_, { returned }) => {
      let query = 'SELECT * FROM loans';
      if (returned === true) query += ' WHERE returned_at IS NOT NULL';
      else if (returned === false) query += ' WHERE returned_at IS NULL';
      const loans = db.prepare(query).all();
      return loans.map(loan => ({
        id: loan.id,
        book_id: loan.book_id,
        borrowerName: loan.borrower_name, 
        loanedAt: loan.loaned_at,       
        returnedAt: loan.returned_at      
      }));
    },
    loan: (_, { id }) => {
      const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(id);
      if (!loan) return null;
      return {
        id: loan.id,
        book_id: loan.book_id,
        borrowerName: loan.borrower_name,
        loanedAt: loan.loaned_at,
        returnedAt: loan.returned_at
      };
    },
  },

  Author: {
    books: (p) =>
      db.prepare("SELECT * FROM books WHERE author_id = ?").all(p.id),
  },
  Book: {
    author: (p) =>
      db.prepare("SELECT * FROM authors WHERE id = ?").get(p.author_id),
  },
  Loan: {
    book: (p) => db.prepare("SELECT * FROM books WHERE id = ?").get(p.book_id),
  },

  Mutation: {
    createAuthor: (_, { name, bio }) => {
      const info = db
        .prepare("INSERT INTO authors (name, bio) VALUES (?, ?)")
        .run(name, bio);
      return { id: info.lastInsertRowid, name, bio };
    },
    updateAuthor: (_, { id, name, bio }) => {
      const author = db.prepare("SELECT * FROM authors WHERE id = ?").get(id);
      if (!author) return null;
      db.prepare("UPDATE authors SET name = ?, bio = ? WHERE id = ?").run(
        name || author.name,
        bio || author.bio,
        id,
      );
      return { ...author, name: name || author.name, bio: bio || author.bio };
    },
    deleteAuthor: (_, { id }) => {
      const books = db.prepare('SELECT id FROM books WHERE author_id = ?').all(id);
      for (const book of books) {
        db.prepare('DELETE FROM loans WHERE book_id = ?').run(book.id);
      }
      db.prepare('DELETE FROM books WHERE author_id = ?').run(id);
      const info = db.prepare('DELETE FROM authors WHERE id = ?').run(id);
      return info.changes > 0;
    },

    createBook: (_, { title, year, authorId }) => {
      const author = db
        .prepare("SELECT * FROM authors WHERE id = ?")
        .get(authorId);
      if (!author) throw new GraphQLError("Author not found");
      const info = db
        .prepare("INSERT INTO books (title, year, author_id) VALUES (?, ?, ?)")
        .run(title, year, authorId);
      return { id: info.lastInsertRowid, title, year, author_id: authorId };
    },
    updateBook: (_, { id, title, year, authorId }) => {
      const book = db.prepare("SELECT * FROM books WHERE id = ?").get(id);
      if (!book) return null;
      db.prepare(
        "UPDATE books SET title = ?, year = ?, author_id = ? WHERE id = ?",
      ).run(
        title || book.title,
        year || book.year,
        authorId || book.author_id,
        id,
      );
      return {
        ...book,
        title: title || book.title,
        year: year || book.year,
        author_id: authorId || book.author_id,
      };
    },
    deleteBook: (_, { id }) => {
      const info = db.prepare("DELETE FROM books WHERE id = ?").run(id);
      return info.changes > 0;
    },

    checkoutBook: (_, { bookId, borrowerName }) => {
      const book = db.prepare("SELECT * FROM books WHERE id = ?").get(bookId);
      if (!book) throw new GraphQLError("Book not found");
      const active = db
        .prepare(
          "SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL",
        )
        .get(bookId);
      if (active) throw new GraphQLError("Book already loaned");
      const info = db
        .prepare(
          "INSERT INTO loans (book_id, borrower_name, loaned_at) VALUES (?, ?, ?)",
        )
        .run(bookId, borrowerName, new Date().toISOString());
      return {
        id: info.lastInsertRowid,
        book_id: bookId,
        borrowerName,
        loanedAt: new Date().toISOString(),
      };
    },
    returnBook: (_, { loanId }) => {
      const loan = db.prepare("SELECT * FROM loans WHERE id = ?").get(loanId);
      if (!loan) throw new GraphQLError("Loan not found");
      if (loan.returned_at) throw new GraphQLError("Already returned");
      const now = new Date().toISOString();
      db.prepare("UPDATE loans SET returned_at = ? WHERE id = ?").run(
        now,
        loanId,
      );
      return { ...loan, returnedAt: now };
    },
  },
};
module.exports = resolvers;
