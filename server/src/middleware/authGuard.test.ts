import { Request, Response, NextFunction } from 'express';
import { authGuard } from './authGuard';

describe('authGuard Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: jest.Mock<NextFunction>;

  beforeEach(() => {
    mockRequest = {
      session: {} as any,
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    nextFunction = jest.fn();
  });

  it('calls next() when user is authenticated', () => {
    mockRequest.session = { authenticated: true } as any;

    authGuard(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalledTimes(1);
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it('returns 401 when session is missing', () => {
    delete mockRequest.session;

    authGuard(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Unauthorized. Please login.' });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('returns 401 when authenticated is false', () => {
    mockRequest.session = { authenticated: false } as any;

    authGuard(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Unauthorized. Please login.' });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('returns 401 when authenticated is undefined', () => {
    mockRequest.session = {} as any;

    authGuard(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(nextFunction).not.toHaveBeenCalled();
  });
});
