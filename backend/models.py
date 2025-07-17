from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker
from datetime import datetime

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String)
    room_id = Column(String)
    approved = Column(Boolean, default=False)
    joined_at = Column(DateTime, default=datetime.utcnow)

class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id = Column(Integer, primary_key=True)
    room_id = Column(String)
    user_name = Column(String)
    message = Column(String)
    timestamp = Column(DateTime, default=datetime.utcnow)

# DB Setup
engine = create_engine("sqlite:///voip.db", echo=True)
SessionLocal = sessionmaker(bind=engine)
